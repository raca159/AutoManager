export interface Project {
  id: number;
  name: string;
  description: string;
  status: 'todo' | 'working' | 'review' | 'completed';
  approved: boolean;
  thread_id: string | null;
  task_count: number;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ProjectState {
  project_id: number;
  status: string;
  approved: boolean;
  interrupted: boolean;
  tasks: Task[];
}

export interface Task {
  id: number;
  project_id: number;
  subject: string;
  description: string | null;
  estimated_days: number;
  status: 'todo' | 'working' | 'review' | 'completed';
  approved: boolean;
  sort_order: number;
  start_date: string | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: number;
  project_id: number;
  sender: 'agent' | 'sme';
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface GanttTask {
  id: number;
  project_id?: number;
  name: string;
  start: string;
  end: string;
  progress: number;
  dependencies: number[];
}

export interface ResumePayload {
  action: 'chat' | 'approve_all' | 'reject_all';
  message?: string;
}
