import { readFileSync, writeFileSync } from "node:fs";
import { PATHS } from "../config.js";
import type { AgentState } from "../types.js";

/** Reads and writes state/state.json (next passage and publishing history). */
export class StateStore {
  constructor(readonly path: string = PATHS.state) {}

  read(): AgentState {
    return JSON.parse(readFileSync(this.path, "utf-8")) as AgentState;
  }

  write(state: AgentState): void {
    writeFileSync(this.path, `${JSON.stringify(state, null, 2)}\n`, "utf-8");
  }
}
