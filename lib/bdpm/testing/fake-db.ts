import type { BdpmDb, DbResult, Query } from "../db";

export interface FakeCall {
  table: string;
  ops: [string, unknown[]][];
}

export function fakeDb(resolve: (call: FakeCall) => DbResult): { db: BdpmDb; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const query = (call: FakeCall): Query => {
    const chain = (name: string) => (...args: unknown[]) => {
      call.ops.push([name, args]);
      return self;
    };
    const self: Query = {
      select: chain("select"),
      eq: chain("eq"),
      neq: chain("neq"),
      in: chain("in"),
      ilike: chain("ilike"),
      order: chain("order"),
      limit: chain("limit"),
      maybeSingle: chain("maybeSingle"),
      then(onFulfilled, onRejected) {
        return Promise.resolve(resolve(call)).then(onFulfilled, onRejected);
      },
    };
    return self;
  };
  const start = (table: string, op: string, args: unknown[]): Query => {
    const call: FakeCall = { table, ops: [[op, args]] };
    calls.push(call);
    return query(call);
  };
  const db: BdpmDb = {
    from: (table) => ({
      select: (...args) => start(table, "select", args),
      insert: (...args) => start(table, "insert", args),
      update: (...args) => start(table, "update", args),
      upsert: (...args) => start(table, "upsert", args),
      delete: (...args) => start(table, "delete", args),
    }),
    rpc: (fn, args) => start(`rpc:${fn}`, "rpc", [args]),
  };
  return { db, calls };
}

export const op = (call: FakeCall, name: string): unknown[][] =>
  call.ops.filter(([opName]) => opName === name).map(([, args]) => args);

export const okData = (data: unknown): DbResult => ({ data, error: null });
