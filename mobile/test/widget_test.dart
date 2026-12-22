import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:beautify/home_page.dart';

void main() {
  testWidgets('empty BEAUTIFY_URL → shows the URL entry screen', (tester) async {
    // Explicit empty URL = the one-off entry fallback. (The app default is
    // the production domain, which would spin up a WebView — not testable
    // in a plain widget environment.)
    await tester.pumpWidget(
      const MaterialApp(home: HomePage(initialUrl: '')),
    );

    expect(find.text('Load'), findsOneWidget);
    expect(find.text('https://example.org/beautify'), findsOneWidget);
  });
}
