import { useStore } from '../../state/store';
import { TopBar } from './TopBar';
import { CanvasStage } from './CanvasStage';
import { OptionPanel } from './OptionPanel';
import { ToolDock } from './ToolDock';
import { useFaceData } from '../../hooks/useFaceData';
import { useSegData } from '../../hooks/useSegData';
import { useBrushLayer } from '../../hooks/useBrushLayer';
import './editor.css';

export function EditorScreen() {
  const glFailed = useStore((s) => s.glFailed);
  const glError = useStore((s) => s.glError);
  useFaceData();
  useSegData();
  useBrushLayer();

  if (glFailed) {
    return (
      <div className="screen editor">
        <div className="editor__fallback">
          <p>This device doesn't support WebGL2, which Beautify needs for editing.</p>
          <p className="editor__fallback-dim">
            Try Safari, or in Chrome enable Settings → System → “Use graphics
            acceleration” and relaunch.
          </p>
          {glError && <p className="editor__fallback-dim">Diagnostics: {glError}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="screen editor">
      <TopBar />
      <CanvasStage />
      <OptionPanel />
      <ToolDock />
    </div>
  );
}
