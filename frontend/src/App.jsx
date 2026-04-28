import { Routes, Route } from 'react-router-dom';
import CanvasPage from './pages/CanvasPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<CanvasPage />} />
    </Routes>
  );
}
