import "server-only";
import { requireBdpmActor, requireWriter } from "./actor";
import { created, ok, readJson, withErrors } from "./http";
import { assertChildOfIdea, createChild, deleteChild, updateChild } from "./repository";
import type { ChildKind } from "./repository";
import { guardIdea, ideaIdFrom } from "./route-kit";
import type { Actor } from "./types";
import { parseUuidParam } from "./validate";

type Ref = readonly [field: string, kind: ChildKind];

interface ChildSpec<I extends object> {
  kind: ChildKind;
  key: string;
  refs?: readonly Ref[];
  extra?: (actor: Actor) => object;
  parse: (body: unknown) => I;
}

async function checkRefs(db: Parameters<typeof assertChildOfIdea>[0], ideaId: string, input: object, refs: readonly Ref[]) {
  const values = input as Record<string, unknown>;
  for (const [field, kind] of refs) {
    const value = values[field];
    if (typeof value === "string") await assertChildOfIdea(db, kind, ideaId, value, field);
  }
}

export function childCollection<I extends object>(spec: ChildSpec<I>) {
  return withErrors<{ id: string }>(async (request, { params }) => {
    const ideaId = await ideaIdFrom(params);
    const { actor, db } = await requireBdpmActor();
    requireWriter(actor);
    const input = spec.parse(await readJson(request));
    await guardIdea(db, actor, ideaId, "board");
    await checkRefs(db, ideaId, input, spec.refs ?? []);
    const row = await createChild(db, spec.kind, ideaId, { ...input, ...(spec.extra?.(actor) ?? {}) });
    return created({ [spec.key]: row });
  });
}

export function childItem<I extends object, P extends string>(spec: ChildSpec<I>, param: P) {
  const target = async (params: Promise<{ id: string } & Record<P, string>>) => {
    const resolved = await params;
    return {
      ideaId: parseUuidParam(resolved.id, "id"),
      childId: parseUuidParam(resolved[param], param),
    };
  };
  const PATCH = withErrors<{ id: string } & Record<P, string>>(async (request, { params }) => {
    const { ideaId, childId } = await target(params);
    const { actor, db } = await requireBdpmActor();
    requireWriter(actor);
    const input = spec.parse(await readJson(request));
    await guardIdea(db, actor, ideaId, "board");
    await checkRefs(db, ideaId, input, spec.refs ?? []);
    return ok({ [spec.key]: await updateChild(db, spec.kind, ideaId, childId, input) });
  });
  const DELETE = withErrors<{ id: string } & Record<P, string>>(async (_request, { params }) => {
    const { ideaId, childId } = await target(params);
    const { actor, db } = await requireBdpmActor();
    requireWriter(actor);
    await guardIdea(db, actor, ideaId, "board");
    await deleteChild(db, spec.kind, ideaId, childId);
    return ok({});
  });
  return { PATCH, DELETE };
}
