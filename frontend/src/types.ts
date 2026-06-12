export interface Project {
  id: number;
  name: string;
  description: string | null;
  identifier: string;
  status: string;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: number;
  project_id: number;
  status: 'pending' | 'processing' | 'reviewing' | 'completed' | 'failed';
  input_document_text: string;
  thread_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: number;
  session_id: number;
  project_id: number;
  parent_id: number | null;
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

export interface SessionState {
  session_id: number;
  status: string;
  interrupted: boolean;
  tasks: Task[];
}

export interface ChatMessage {
  id: number;
  session_id: number;
  task_id: number | null;
  sender: 'agent' | 'sme';
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface GanttTask {
  id: number;
  name: string;
  start: string;
  end: string;
  progress: number;
  dependencies: number[];
}

export interface GanttResponse {
  tasks: GanttTask[];
}

export interface ResumePayload {
  action: 'chat' | 'approve_all' | 'reject_all' | 'approve_task' | 'reject_task';
  task_id?: number;
  message?: string;
}
