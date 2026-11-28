import { isIranRegion } from "../../config/region";
import { sendPatternMessage } from "../otp/ippanel.client";
import { normalizeAndValidateIranPhone } from "../otp/otp.service";

const DEFAULT_PATTERN = "lhekmovs0p3m7gt";
const DEFAULT_PHONES = ["09215971940", "09137495271", "09132393966"];

const patternCode = () =>
  process.env.TEAM_ORDER_PAID_PATTERN?.trim() || DEFAULT_PATTERN;

const teamPhones = (): string[] => {
  const configured = process.env.TEAM_ORDER_PAID_PHONES?.trim();
  const raw = configured
    ? configured.split(",").map((phone) => phone.trim()).filter(Boolean)
    : DEFAULT_PHONES;

  const phones: string[] = [];
  for (const phone of raw) {
    try {
      phones.push(normalizeAndValidateIranPhone(phone));
    } catch (err) {
      console.error(
        `[team-sms] skip invalid phone ${phone}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
  return phones;
};

const sendTeamOrderPaidSms = async (orderId: number) => {
  if (process.env.OTP_MOCK_SMS === "true") {
    console.info(
      `[team-sms] mock order=${orderId} pattern=${patternCode()} phones=${teamPhones().join(",")}`,
    );
    return;
  }

  const recipients = teamPhones();
  if (!recipients.length) return;

  await sendPatternMessage({
    patternCode: patternCode(),
    recipients,
    variables: { order_number: String(orderId) },
  });
};

/** Team pattern: scan file of this order is ready. Fired once when the order is newly paid. */
export const notifyTeamOrderPaid = (orderId: number): void => {
  if (!isIranRegion()) return;
  if (!Number.isInteger(orderId) || orderId <= 0) return;

  void sendTeamOrderPaidSms(orderId).catch((err) => {
    console.error(
      `[team-sms] order=${orderId} failed: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  });
};
