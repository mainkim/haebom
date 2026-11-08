import { NextResponse } from "next/server";
import {
  applyDemoFixes,
  applyGroundedStimuli,
  addStudySource,
  approveStudy,
  createNewDraftFromPublished,
  createStudyFromPrompt,
  duplicateStudy,
  expandStudyLineageFromDoi,
  getDataOverview,
  getParticipantTimeline,
  getStudy,
  getStudyBundle,
  getStudyLineage,
  ingestEvents,
  joinStudy,
  linkStudySources,
  listStudies,
  previewGroundedStimuli,
  publishStudy,
  recordConsent,
  updateStudyListing,
  removeStudySource,
  runStudyLiteratureCopilot,
  searchStudyLiterature,
  seedDemoStudy,
  seedSourceLibrary,
  submitForReview,
  submitStep,
  updateDraftMeta,
  updateDraftSpec,
  getRuntime
} from "@/lib/study-service";
import { buildExports, buildXlsxBase64 } from "@/lib/export";
import { compareConditions, runQa } from "@/lib/qa";
import { DEMO_PROMPT } from "@/lib/ai/generator";
import { applyCors } from "@/lib/miniapp-cors";
import {
  claimUnownedStudies,
  legacyClaimEnabled,
  participantAction,
  readResearcher,
  studyOwnedBy,
  withResearcherDb
} from "@/lib/researcher-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(req: Request, body: unknown, status = 200) {
  const res = NextResponse.json(body, { status });
  applyCors(req, res.headers, "GET, POST, OPTIONS");
  return res;
}

export function OPTIONS(req: Request) {
  const res = new NextResponse(null, { status: 204 });
  applyCors(req, res.headers, "GET, POST, OPTIONS");
  return res;
}

async function ownedOrNull(researcherId: string, studyId: unknown) {
  if (typeof studyId !== "string" || !studyId) return null;
  const study = await getStudy(studyId);
  if (!studyOwnedBy(study, researcherId)) return null;
  return study;
}

export async function GET(req: Request) {
  const researcher = await readResearcher(req.headers);
  if (!researcher) return json(req, { error: "인증이 필요합니다." }, 401);
  const studies = (await listStudies()).filter((s) => s.ownerResearcherId === researcher.id);
  const rows = await Promise.all(
    studies.map(async (s) => {
      const bundle = await getStudyBundle(s.id);
      const overview = await getDataOverview(s.id);
      return {
        ...s,
        designLabel:
          bundle?.draft?.spec.design.factors.map((f) => f.levels.length).join("x") ??
          bundle?.current?.spec.design.factors.map((f) => f.levels.length).join("x") ??
          "",
        completedN: overview?.overview.totalCompleted ?? 0,
        assignedN: overview?.overview.totalAssigned ?? 0
      };
    })
  );
  return json(req, { studies: rows, demoPrompt: DEMO_PROMPT, demoMode: true });
}

export async function POST(req: Request) {
  let body: Record<string, any>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json(req, { error: "잘못된 요청입니다." }, 400);
    }
    body = parsed as Record<string, any>;
  } catch {
    return json(req, { error: "잘못된 요청입니다." }, 400);
  }
  const action = typeof body.action === "string" ? body.action : "";

  let researcherId: string | null = null;
  if (!participantAction(action)) {
    const researcher = await readResearcher(req.headers);
    if (!researcher) return json(req, { error: "인증이 필요합니다." }, 401);
    researcherId = researcher.id;
    if (typeof body.studyId === "string" && !(await ownedOrNull(researcher.id, body.studyId))) {
      return json(req, { error: "Not found" }, 404);
    }
    if (action === "timeline") {
      const participantId = typeof body.participantId === "string" ? body.participantId : "";
      const timeline = participantId ? await getParticipantTimeline(participantId) : null;
      const study = timeline ? await getStudy(timeline.participant.studyId) : null;
      if (!studyOwnedBy(study, researcher.id)) return json(req, { error: "Not found" }, 404);
    }
  }

  try {
    switch (action) {
      case "create_from_prompt": {
        const result = await createStudyFromPrompt(body.prompt, {
          title: body.title,
          targetN: body.targetN,
          isDemo: body.isDemo,
          ownerResearcherId: researcherId ?? undefined
        });
        return json(req, result);
      }
      case "seed_demo": {
        const result = await seedDemoStudy({ ownerResearcherId: researcherId ?? undefined });
        return json(req, result);
      }
      case "claim_legacy": {
        if (!legacyClaimEnabled() || !researcherId) {
          return json(req, { error: "Not found" }, 404);
        }
        const claimed = await withResearcherDb((db) => claimUnownedStudies(db, researcherId!));
        return json(req, { claimed });
      }
      case "update_draft_meta": {
        return json(
          req,
          await updateDraftMeta(String(body.studyId), {
            title: typeof body.title === "string" ? body.title : undefined,
            researchQuestion: typeof body.researchQuestion === "string" ? body.researchQuestion : undefined,
            hypotheses: Array.isArray(body.hypotheses)
              ? (body.hypotheses as unknown[]).filter((item): item is string => typeof item === "string")
              : undefined
          })
        );
      }
      case "get_bundle": {
        const bundle = await getStudyBundle(body.studyId);
        if (!bundle) return json(req, { error: "Not found" }, 404);
        const diffs = compareConditions(bundle.draft?.spec ?? bundle.current!.spec);
        const qa = runQa(bundle.draft?.spec ?? bundle.current!.spec, {
          publishedLocked: bundle.draft?.status === "published"
        });
        return json(req, { ...bundle, diffs, qa });
      }
      case "update_stimulus": {
        const result = await updateDraftSpec(body.studyId, (spec) => {
          const stim = spec.stimuli.find((s) => s.id === body.stimulusId);
          if (!stim) throw new Error("Stimulus not found");
          Object.assign(stim, body.patch);
          return spec;
        });
        return json(req, result);
      }
      case "update_measure": {
        const result = await updateDraftSpec(body.studyId, (spec) => {
          const m = spec.measures.find((x) => x.id === body.measureId);
          if (!m) throw new Error("Measure not found");
          Object.assign(m, body.patch);
          return spec;
        });
        return json(req, result);
      }
      case "apply_demo_fixes": {
        return json(req, await applyDemoFixes(body.studyId));
      }
      case "submit_review": {
        return json(req, await submitForReview(body.studyId));
      }
      case "approve": {
        return json(req, await approveStudy(body.studyId, { forceClearBlockers: body.forceClearBlockers }));
      }
      case "publish": {
        return json(req, await publishStudy(body.studyId));
      }
      case "new_draft": {
        return json(req, await createNewDraftFromPublished(body.studyId));
      }
      case "join": {
        return json(req, await joinStudy(body.joinCode, body.channel ?? "web"));
      }
      case "runtime": {
        const runtime = await getRuntime(body.participantId);
        if (!runtime) return json(req, { error: "Not found" }, 404);
        return json(req, runtime);
      }
      case "consent": {
        return json(req, await recordConsent(body.participantId));
      }
      case "submit_step": {
        return json(
          req,
          await submitStep({
            participantId: body.participantId,
            stepId: body.stepId,
            responses: body.responses,
            criteriaOpened: body.criteriaOpened,
            recommendationSelected: body.recommendationSelected,
            stimulusDurationMs: body.stimulusDurationMs
          })
        );
      }
      case "events": {
        return json(req, await ingestEvents(body.events ?? []));
      }
      case "data_overview": {
        const data = await getDataOverview(body.studyId);
        if (!data) return json(req, { error: "Not found" }, 404);
        const participants = data.participants.map((participant) => ({
          id: participant.id,
          sessionId: participant.sessionId,
          createdAt: participant.createdAt
        }));
        return json(req, { ...data, participants });
      }
      case "timeline": {
        const data = await getParticipantTimeline(body.participantId);
        if (!data) return json(req, { error: "Not found" }, 404);
        const { externalAuthRef: _hidden, ...participant } = data.participant;
        return json(req, { ...data, participant });
      }
      case "export": {
        const files = await buildExports(body.studyId);
        return json(req, files);
      }
      case "export_xlsx": {
        const xlsx = await buildXlsxBase64(body.studyId);
        return json(req, xlsx);
      }
      case "duplicate": {
        return json(req, await duplicateStudy(body.studyId));
      }
      case "add_source": {
        return json(
          req,
          await addStudySource(body.studyId, {
            title: body.title,
            text: body.text,
            authors: body.authors,
            year: body.year,
            kind: body.kind,
            citesSourceIds: body.citesSourceIds
          })
        );
      }
      case "remove_source": {
        return json(req, await removeStudySource(body.studyId, body.sourceId));
      }
      case "link_sources": {
        return json(
          req,
          await linkStudySources(body.studyId, body.fromSourceId, body.toSourceId, body.note)
        );
      }
      case "lineage": {
        const data = await getStudyLineage(body.studyId);
        if (!data) return json(req, { error: "Not found" }, 404);
        return json(req, data);
      }
      case "preview_grounded_stimuli": {
        return json(req, await previewGroundedStimuli(body.studyId, body.query));
      }
      case "apply_grounded_stimuli": {
        return json(req, await applyGroundedStimuli(body.studyId, body.query));
      }
      case "seed_source_library": {
        return json(req, await seedSourceLibrary(body.studyId));
      }
      case "expand_lineage": {
        if (!body.doi || typeof body.doi !== "string") {
          return json(req, { error: "doi required" }, 400);
        }
        return json(
          req,
          await expandStudyLineageFromDoi(body.studyId, body.doi, {
            refLimit: body.refLimit,
            citeLimit: body.citeLimit,
            similarLimit: body.similarLimit
          })
        );
      }
      case "search_literature": {
        if (!body.query || typeof body.query !== "string") {
          return json(req, { error: "query required" }, 400);
        }
        return json(req, await searchStudyLiterature(body.studyId, body.query));
      }
      case "run_literature_copilot": {
        return json(req, await runStudyLiteratureCopilot(body.studyId, body.query));
      }
      case "update_listing": {
        const listing = body.listing === "public" || body.listing === "private" ? body.listing : undefined;
        if (body.listing !== undefined && listing === undefined) {
          return json(req, { error: "listing must be public or private" }, 400);
        }
        const minutes =
          body.estimatedMinutes === null || body.estimatedMinutes === ""
            ? null
            : body.estimatedMinutes === undefined
              ? undefined
              : Number(body.estimatedMinutes);
        return json(
          req,
          await updateStudyListing(body.studyId, {
            listing,
            publicDescription: typeof body.publicDescription === "string" ? body.publicDescription : undefined,
            estimatedMinutes: minutes
          })
        );
      }
      default:
        return json(req, { error: `Unknown action: ${action}` }, 400);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return json(req, { error: message }, 400);
  }
}
