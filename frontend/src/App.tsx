import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import GanttChart from './components/GanttChart';
import KanbanBoard from './components/KanbanBoard';
import ReviewView from './components/ReviewView';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/projects/:id" element={<GanttChart />} />
        <Route path="/sessions/:id/kanban" element={<KanbanBoard />} />
        <Route path="/sessions/:id/review" element={<ReviewView />} />
      </Route>
    </Routes>
  );
}
