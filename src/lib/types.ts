// Shared domain types. Later phases fill in the optional parts.

export type ShapeStyle = 'geometric' | 'organic' | 'textile' | 'figurative';

export interface Artwork {
  id: string;
  title: string;
  artist: string;
  date: string;
  medium: string;
  classification: string;
  floor: number;
  imageUrl?: string;
  factCard: string;
  tags: {
    themes: string[];
    materials: string[];
    forms: string[];
    colors: string[]; // hex
  };
  shapeStyle: ShapeStyle;
  famous?: boolean;
  placeholder?: boolean;
}

export type ConnectionType =
  | 'movement'
  | 'influence'
  | 'material'
  | 'technique'
  | 'exhibited-together';

export interface Connection {
  id: string;
  from: string;
  to: string;
  type: ConnectionType;
  text: string;
}

export interface CalibrationAnswers {
  color?: { hex: string; name?: string; brightness: number } | null;
  wish?: string | null; // "I wish everything were a little more ___"
  atmosphere?: { drawing?: string; name?: string } | null; // drawing = PNG data URL
  unexpected?: { tracing?: string; seen?: string; justShapes?: boolean } | null;
  expression?: { kind: 'pose' | 'face' | 'sound'; value: string } | null;
  skipped?: string[];
}

export type StopStatus = 'upcoming' | 'completed' | 'skipped';

export interface RouteStop {
  artworkId: string;
  personalReason: string;
  connectionId: string | null; // documented connection from the previous stop
  status: StopStatus;
  completedAt?: number;
  matchStrength?: number; // 0..1
}

export interface SharedStop {
  artworkId: string;
  otherCardId: string;
  otherName?: string;
  at: number;
  angle: number; // direction of the engraved line, degrees
}

export type SessionPhase = 'new' | 'calibrating' | 'routed' | 'revealed' | 'exported';

export interface Session {
  cardId: string;
  createdAt: number;
  updatedAt: number;
  phase: SessionPhase;
  calibration: CalibrationAnswers;
  calibrationStep: number;
  route: RouteStop[] | null;
  routeSource?: 'claude' | 'fallback' | 'demo';
  sharedStops: SharedStop[];
  finalShape: { params: Record<string, number | string>; caption: string } | null;
}
