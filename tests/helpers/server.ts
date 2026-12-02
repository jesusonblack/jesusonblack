import { setupServer } from "msw/node";

/** Shared msw server: unit tests never reach the real network. */
export const server = setupServer();

export const GRAPH = "https://graph.facebook.com/v24.0";
