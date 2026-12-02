/** Base class for errors the agent reports and exits on. */
export class ArautoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArautoError";
  }
}

/** The Instagram Graph API refused a request or kept failing. */
export class GraphApiError extends ArautoError {
  constructor(
    message: string,
    readonly code?: number,
    readonly subcode?: number,
  ) {
    super(message);
    this.name = "GraphApiError";
  }
}

/** Configuration or repository secrets are missing or invalid. */
export class ConfigError extends ArautoError {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}
