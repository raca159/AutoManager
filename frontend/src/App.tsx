import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import GanttChart from './components/GanttChart'
import KanbanBoard from './components/KanbanBoard'
import ReviewView from './components/ReviewView'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<GanttChart />} />
        <Route path="/kanban" element={<KanbanBoard />} />
        <Route path="/projects/:id/review" element={<ReviewView />} />
      </Route>
    </Routes>
  )
}
