import { useStore } from './state/store';
import { HomeScreen } from './components/home/HomeScreen';
import { EditorScreen } from './components/editor/EditorScreen';
import { ExportSheet } from './components/common/ExportSheet';
import { PwaPrompts } from './components/common/PwaPrompts';
import { Toast } from './components/common/Toast';

export default function App() {
  const screen = useStore((s) => s.screen);
  return (
    <>
      {screen === 'home' ? <HomeScreen /> : <EditorScreen />}
      <ExportSheet />
      <PwaPrompts />
      <Toast />
    </>
  );
}
