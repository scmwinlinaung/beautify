import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

/// Full-screen WebView wrapper around the deployed Beautify PWA.
///
/// The PWA runs untouched: WebGL rendering, face/segmentation models and
/// gestures all execute inside the WebView. The wrapper only supplies what a
/// browser can't: camera permission plumbing, a native share sheet for
/// exports, and service-worker-backed offline caching (Android).
class HomePage extends StatefulWidget {
  const HomePage({super.key, required this.initialUrl});

  /// Value of the BEAUTIFY_URL dart-define ('' → URL entry screen).
  final String initialUrl;

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  InAppWebViewController? _controller;
  String? _url;
  bool _loading = true;
  bool _failed = false;
  final TextEditingController _entryController = TextEditingController(text: 'https://');

  @override
  void initState() {
    super.initState();
    final raw = widget.initialUrl.trim();
    if (raw.isNotEmpty) _url = _normalizeUrl(raw);
  }

  @override
  void dispose() {
    _entryController.dispose();
    super.dispose();
  }

  String _normalizeUrl(String raw) {
    final u = raw.trim();
    return u.contains('://') ? u : 'https://$u';
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      // Android back button steps back through WebView history before exiting.
      canPop: false,
      onPopInvokedWithResult: _onPop,
      child: Scaffold(
        // Matches the PWA home backdrop so the loading flash and any edge
        // strips stay in-brand (light pink, not black).
        backgroundColor: const Color(0xFFFFF5F8),
        // No SafeArea: the WebView runs edge-to-edge and the PWA pads itself
        // via env(safe-area-inset-*) (viewport-fit=cover), like a standalone
        // home-screen install.
        body: _url == null ? _buildUrlEntry() : _buildWebView(),
      ),
    );
  }

  // ---- URL entry (no BEAUTIFY_URL baked in) ----

  Widget _buildUrlEntry() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(20),
              child: Image.asset(
                'assets/icon/app_icon.png',
                width: 84,
                height: 84,
                filterQuality: FilterQuality.medium,
              ),
            ),
            const SizedBox(height: 16),
            const Text(
              'Beautify',
              style: TextStyle(fontSize: 28, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 6),
            Text(
              'Enter the address of your Beautify web app',
              style: TextStyle(color: Colors.black.withValues(alpha: 0.55), fontSize: 13.5),
            ),
            const SizedBox(height: 24),
            TextField(
              controller: _entryController,
              keyboardType: TextInputType.url,
              autofocus: true,
              autocorrect: false,
              enableSuggestions: false,
              textInputAction: TextInputAction.go,
              onSubmitted: (_) => _loadEntryUrl(),
              decoration: InputDecoration(
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                hintText: 'https://example.org/beautify',
              ),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _loadEntryUrl,
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
              child: const Text('Load'),
            ),
          ],
        ),
      ),
    );
  }

  void _loadEntryUrl() {
    final raw = _entryController.text.trim();
    if (raw.isEmpty) return;
    setState(() {
      _url = _normalizeUrl(raw);
      _failed = false;
      _loading = true;
    });
  }

  // ---- WebView ----

  Widget _buildWebView() {
    return Stack(
      children: [
        InAppWebView(
          initialUrlRequest: URLRequest(url: WebUri(_url!)),
          initialSettings: InAppWebViewSettings(
            // Performance: opaque compositing, no page-level zoom (the editor
            // owns all touch gestures), hybrid composition on Android for
            // reliable WebGL + touch throughput.
            transparentBackground: false,
            supportZoom: false,
            useHybridComposition: true,
            allowsBackForwardNavigationGestures: false,
            // Persistence: localStorage + HTTP cache across launches.
            domStorageEnabled: true,
            cacheEnabled: true,
            // Camera capture: the PWA's <video> preview must autoplay.
            mediaPlaybackRequiresUserGesture: false,
            allowsInlineMediaPlayback: true,
            // Fires onDownloadStartRequest for non-blob downloads.
            useOnDownloadStart: true,
          ),
          onWebViewCreated: (controller) {
            _controller = controller;
            controller.addJavaScriptHandler(
              handlerName: 'saveFile',
              callback: _saveFile,
            );
          },
          onLoadStart: (_, _) => setState(() {
            _loading = true;
            _failed = false;
          }),
          onLoadStop: (controller, url) async {
            setState(() => _loading = false);
            // WKWebView doesn't populate env(safe-area-inset-*) for page CSS
            // like Safari does, so the app's topbar/dock would sit under the
            // status bar. Inject the real insets as the CSS vars it reads.
            final insets = MediaQuery.paddingOf(context);
            await controller.evaluateJavascript(
              source: '''
                (function(){var s=document.documentElement.style;
                  s.setProperty('--safe-top','${insets.top}px');
                  s.setProperty('--safe-bottom','${insets.bottom}px');
                  s.setProperty('--safe-left','${insets.left}px');
                  s.setProperty('--safe-right','${insets.right}px');})();
              ''',
            );
          },
          onReceivedError: _onReceivedError,
          onPermissionRequest: _onPermissionRequest,
          onDownloadStartRequest: _onDownloadRequest,
        ),
        if (_loading && !_failed)
          const Positioned(
            left: 0,
            right: 0,
            top: 0,
            child: LinearProgressIndicator(minHeight: 2),
          ),
        if (_failed) _buildErrorPanel(),
      ],
    );
  }

  Widget _buildErrorPanel() {
    return Container(
      color: const Color(0xFFFFF5F8),
      alignment: Alignment.center,
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.cloud_off, size: 48, color: Colors.black26),
          const SizedBox(height: 12),
          Text(
            'Could not load the page.\nCheck the address and your connection.',
            textAlign: TextAlign.center,
            style: TextStyle(color: Colors.black.withValues(alpha: 0.7), fontSize: 14),
          ),
          const SizedBox(height: 20),
          FilledButton(onPressed: _reload, child: const Text('Retry')),
          TextButton(
            onPressed: () => setState(() => _url = null),
            child: const Text('Change address'),
          ),
        ],
      ),
    );
  }

  Future<void> _reload() async {
    setState(() => _failed = false);
    await _controller?.reload();
  }

  Future<void> _onPop(bool didPop, Object? result) async {
    if (didPop) return;
    final controller = _controller;
    if (controller != null && (await controller.canGoBack()) == true) {
      await controller.goBack();
      return;
    }
    // Nothing left in history: close the app (Android).
    await SystemNavigator.pop();
  }

  // ---- WebView callbacks ----

  Future<void> _onReceivedError(
    InAppWebViewController? controller,
    WebResourceRequest request,
    WebResourceError error,
  ) async {
    if (request.isForMainFrame == true) {
      setState(() {
        _failed = true;
        _loading = false;
      });
    }
  }

  /// Grants the WebView's own getUserMedia request for the camera. iOS
  /// WKWebView handles camera prompts natively (NSCameraUsageDescription).
  Future<PermissionResponse?> _onPermissionRequest(
    InAppWebViewController controller,
    PermissionRequest request,
  ) {
    final camera = request.resources
        .where((r) => r == PermissionResourceType.CAMERA)
        .toList();
    return Future.value(
      PermissionResponse(
        resources: camera,
        action: camera.isNotEmpty
            ? PermissionResponseAction.GRANT
            : PermissionResponseAction.DENY,
      ),
    );
  }

  /// Fallback for plain http(s) downloads. Exports of the edited photo use
  /// the saveFile JS handler instead (blob: URLs can't be fetched natively),
  /// so this only sees real links the page navigates to.
  Future<void> _onDownloadRequest(
    InAppWebViewController controller,
    DownloadStartRequest request,
  ) async {
    if (request.url.scheme == 'blob') return;
    try {
      final name = request.suggestedFilename ??
          'beautify-${DateTime.now().millisecondsSinceEpoch}';
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}${Platform.pathSeparator}$name');
      final client = HttpClient();
      final rq = await client.getUrl(request.url);
      final rs = await rq.close();
      await rs.pipe(file.openWrite());
      client.close();
      await _share([XFile(file.path)], file);
    } catch (_) {
      // Silent: the web app's own flow is the primary path.
    }
  }

  /// JS bridge: the PWA calls
  /// `window.flutter_inappwebview.callHandler('saveFile', name, mime, base64)`
  /// when it detects the wrapper, handing over the exported photo. Opens the
  /// native share sheet (Save to Photos / Files / …).
  Future<dynamic> _saveFile(List<dynamic> args) async {
    if (args.length < 3) return false;
    final name = args[0] as String? ?? 'beautify';
    final mime = args[1] as String? ?? 'image/jpeg';
    final b64 = (args[2] as String? ?? '').replaceAll(RegExp(r'\s'), '');
    if (b64.isEmpty) return false;
    try {
      final bytes = base64.decode(b64);
      final ext = mime.contains('png') ? 'png' : 'jpg';
      final safe = name.replaceAll(RegExp(r'[^\w.-]'), '_');
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}${Platform.pathSeparator}$safe.$ext');
      await file.writeAsBytes(bytes, flush: true);
      await _share([XFile(file.path, mimeType: mime)], file);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> _share(List<XFile> files, File tempFile) async {
    try {
      await SharePlus.instance.share(ShareParams(files: files));
    } finally {
      try {
        await tempFile.delete();
      } catch (_) {}
    }
  }
}
