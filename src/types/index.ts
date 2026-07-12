export type Participant = {
  socketId: string;
  name: string;
  mic: boolean;
  camera: boolean;
  isHost: boolean;
};

export type ChatMessage = {
  name: string;
  text: string;
  timestamp: number;
};

export type ClipboardShare = {
  name: string;
  code: string;
  language?: string;
  timestamp: number;
};

export type CursorUpdate = {
  name: string;
  file: string;
  line: number;
};

export const AI_COMMANDS = [
  "Explain this code",
  "Optimize",
  "Find bug",
  "Generate tests",
  "Convert to Python",
  "Convert to Rust",
  "Summarize session",
] as const;

export type AiCommand = (typeof AI_COMMANDS)[number];
