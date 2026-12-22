import { useStore } from '../../state/store';
import { TopBar } from './TopBar';
import { CanvasStage } from './CanvasStage';
import { OptionPanel } from './OptionPanel';
import { ToolDock } from './ToolDock';
import { useFaceData } from '../../hooks/useFaceData';
import { useSegData } from '../../hooks/useSegData';
import './editor.css';

export function EditorScreen() {
  const glFailed = useStore((s) => s.glFailed);
  useFaceData();
  useSegData();

  if (glFailed) {
    return (
      <div className="screen editor">
        <div className="editor__fallback">
          <p>This device doesn't support WebGL2, which Beautify needs for editing.</p>
          <p className="editor__fallback-dim">Try a recent Chrome, Safari, or Firefox.</p>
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
