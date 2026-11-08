import type { DbShape } from "./types";

export function emptyDb(): DbShape {
  return {
    meta: {
      app: "haebom",
      schemaVersion: 1,
      demoMode: true,
      updatedAt: new Date().toISOString()
    },
    researchers: [],
    researcherCodes: [],
    researcherSessions: [],
    studies: [],
    versions: [],
    participants: [],
    sessions: [],
    assignments: [],
    consents: [],
    surveyResponses: [],
    events: [],
    stimulusExposures: [],
    qualityFlags: [],
    eventIdIndex: {}
  };
}

/** Older documents predate researcher accounts. Fill missing collections in place on read. */
export function normalizeDb(db: DbShape): DbShape {
  db.meta ??= {
    app: "haebom",
    schemaVersion: 1,
    demoMode: true,
    updatedAt: new Date().toISOString()
  };
  db.studies ??= [];
  db.versions ??= [];
  db.participants ??= [];
  db.sessions ??= [];
  db.assignments ??= [];
  db.consents ??= [];
  db.surveyResponses ??= [];
  db.events ??= [];
  db.stimulusExposures ??= [];
  db.qualityFlags ??= [];
  db.eventIdIndex ??= {};
  db.researchers ??= [];
  db.researcherCodes ??= [];
  db.researcherSessions ??= [];
  return db;
}

export function nowIso(): string {
  return new Date().toISOString();
}
