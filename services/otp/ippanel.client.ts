import { normalizeSenderNumber } from "./phone";

const IPPANEL_BASE_URL =
  process.env.IPPANEL_BASE_URL || "https://edge.ippanel.com/v1";

type IpPanelMeta = {
  status?: boolean;
  message?: string;
  message_code?: string;
};

type IpPanelResponse = {
  data?: { message_outbox_ids?: number[] };
  meta?: IpPanelMeta;
};

export class IpPanelError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = "IpPanelError";
  }
}

const ipPanelAuth = () => {
  const apiKey = process.env.IPPANEL_API_KEY;
  const fromNumber = normalizeSenderNumber(
    process.env.IPPANEL_FROM_NUMBER || "",
  );

  if (!apiKey) {
    throw new IpPanelError("IPPANEL_API_KEY is not configured");
  }
  if (!fromNumber || fromNumber === "+98") {
    throw new IpPanelError("IPPANEL_FROM_NUMBER is not configured");
  }

  return { apiKey, fromNumber };
};

export const sendPatternMessage = async (params: {
  patternCode: string;
  recipients: string[];
  variables: Record<string, string>;
}): Promise<IpPanelResponse> => {
  const { apiKey, fromNumber } = ipPanelAuth();
  if (!params.patternCode) {
    throw new IpPanelError("IPPanel pattern code is not configured");
  }
  if (!params.recipients.length) {
    throw new IpPanelError("IPPanel recipients are empty");
  }

  let response: Response;
  try {
    response = await fetch(`${IPPANEL_BASE_URL}/api/send`, {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        sending_type: "pattern",
        from_number: fromNumber,
        code: params.patternCode,
        recipients: params.recipients,
        params: params.variables,
      }),
    });
  } catch (err) {
    throw new IpPanelError(
      `IPPanel network error: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const raw = await response.text();
  let body: IpPanelResponse | null = null;
  try {
    body = raw ? (JSON.parse(raw) as IpPanelResponse) : null;
  } catch {
    body = null;
  }

  if (!response.ok || body?.meta?.status === false) {
    const snippet = raw.replace(/\s+/g, " ").slice(0, 240);
    throw new IpPanelError(
      body?.meta?.message ||
        `Failed to send SMS via IPPanel (HTTP ${response.status})${
          snippet ? `: ${snippet}` : ""
        }`,
      response.status,
      body ?? { raw: snippet },
    );
  }

  return body || {};
};

export const sendPatternSms = async (params: {
  recipient: string;
  code: string;
}): Promise<IpPanelResponse> => {
  const patternCode = process.env.AUTH_OTP_PATTERN;
  if (!patternCode) {
    throw new IpPanelError("AUTH_OTP_PATTERN is not configured");
  }

  return sendPatternMessage({
    patternCode,
    recipients: [params.recipient],
    variables: { code: params.code },
  });
};
