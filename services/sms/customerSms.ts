import { eq } from "drizzle-orm";
import { db } from "../../db";
import { users } from "../../db/schema/users";
import { isIranRegion } from "../../config/region";
import { sendPatternMessage } from "../otp/ippanel.client";
import { normalizeAndValidateIranPhone } from "../otp/otp.service";

const DESIGN_READY_PATTERN = "3fekfe0jjt8yrla";
const TICKET_REPLY_PATTERN = "4vx185giydo7as0";

const phoneForUser = async (userId: number): Promise<string | null> => {
  const [row] = await db
    .select({ phoneNumber: users.phoneNumber })
    .from(users)
    .where(eq(users.id, userId));
  if (!row?.phoneNumber) return null;
  try {
    return normalizeAndValidateIranPhone(row.phoneNumber);
  } catch (err) {
    console.error(
      `[customer-sms] user=${userId} invalid phone: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return null;
  }
};

const sendToUser = async (
  label: string,
  userId: number,
  patternCode: string,
  variables: Record<string, string>,
) => {
  if (process.env.OTP_MOCK_SMS === "true") {
    console.info(
      `[customer-sms] mock ${label} user=${userId} pattern=${patternCode} ${JSON.stringify(variables)}`,
    );
    return;
  }

  const recipient = await phoneForUser(userId);
  if (!recipient) {
    console.error(`[customer-sms] ${label} user=${userId} has no mobile number`);
    return;
  }

  await sendPatternMessage({
    patternCode,
    recipients: [recipient],
    variables,
  });
};

const notify = (
  label: string,
  userId: number,
  patternCode: string,
  variables: Record<string, string>,
) => {
  if (!isIranRegion()) return;
  if (!Number.isInteger(userId) || userId <= 0) return;

  void sendToUser(label, userId, patternCode, variables).catch((err) => {
    console.error(
      `[customer-sms] ${label} user=${userId} failed: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  });
};

/** Design file is ready for download. Sent to the order owner. */
export const notifyCustomerDesignReady = (orderId: number, userId: number): void => {
  if (!Number.isInteger(orderId) || orderId <= 0) return;
  notify(
    "design-ready",
    userId,
    process.env.DESIGN_READY_PATTERN?.trim() || DESIGN_READY_PATTERN,
    { order_number: String(orderId) },
  );
};

/** Admin replied on this ticket. Sent to the ticket owner. */
export const notifyCustomerTicketReply = (ticketId: number, userId: number): void => {
  if (!Number.isInteger(ticketId) || ticketId <= 0) return;
  notify(
    "ticket-reply",
    userId,
    process.env.TICKET_REPLY_PATTERN?.trim() || TICKET_REPLY_PATTERN,
    { ticket_number: String(ticketId) },
  );
};
