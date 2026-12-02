// Shared domain types. Later phases fill in the optional parts.

export type ShapeStyle = 'geometric' | 'organic' | 'textile' | 'figurative';

export interface ArtistRef {
  id: number;
  name: string;
  bio: string; // e.g. "American, 1930–2025" (from MoMA)
  role: string;
}

/** A work in the route pool (src/data/pool.json, built by scripts/moma/build-pool.mjs). */
export interface Artwork {
  id: string; // "moma-<objectID>"
  objectID: number;
  title: string;
  artist: string;
  artists: ArtistRef[];
  date: string;
  dateBegin: number | null;
  medium: string;
  classification: string;
  department: string;
  description: string | null; // MoMA-written
  floor: number | null;
  floorSource: 'verified' | 'curated' | 'moma-current' | 'moma-last-known' | 'estimated';
  gallery: string | null;
  factCard: string | null; // team-written, verified
  tags: {
    themes: string[];
    materials: string[];
    forms: string[];
    colors: string[]; // hex, curated only
  };
  shapeStyle: ShapeStyle;
  famous: boolean;
  exhibitionIds: number[];
  momaUrl: string;
  curated: boolean;
}

export interface Exhibition {
  id: number;
  title: string;
  dates: string;
  objectCount: number | null;
}

export type ConnectionType =
  | 'movement'
  | 'influence'
  | 'material'
  | 'technique'
  | 'exhibited-together';

/** How a connection was established. Only 'reviewed' and 'moma-data' are documented facts. */
export type ConnectionSource = 'reviewed' | 'moma-data';

export interface Connection {
  id: string;
  from: string;
  to: string;
  type: ConnectionType;
  text: string;
  source: ConnectionSource;
}

/**
 * One answer to a Tuning In question. Question-agnostic: the five questions are
 * defined in src/lib/route/questions.ts and can change without touching the engine.
 */
export interface Answer {
  questionId: string;
  skipped?: boolean;
  text?: string; // free text, or the label of a chosen option
  choice?: string; // option id, if the question has options
  color?: { hex: string; name: string };
  image?: string; // PNG data URL (drawing / tracing), sent to Claude as vision input
}

export type CalibrationAnswers = Record<string, Answer>;

export type StopStatus = 'upcoming' | 'completed' | 'skipped';

export interface RouteStop {
  artworkId: string;
  personalReason: string;
  connectionId: string | null; // documented connection from the previous stop
  personalLink?: string; // interpretation linking it to the previous stop (dotted line)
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
  routeIntro?: string;
  sharedStops: SharedStop[];
  finalShape: { params: Record<string, number | string>; caption: string } | null;
}
