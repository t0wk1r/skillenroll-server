import { ApiError } from "../../utils/api-error.js";

const BASE = "https://sandbox.sslcommerz.com";

const VALIDATION =
  "/validator/api/validationserverAPI.php";

const QUERY =
  "/validator/api/merchantTransIDvalidationAPI.php";

type JsonRecord = Record<string, unknown>;

// Validate application origin
function getOrigin(key: string, fallback: string) {
  try {
    const url = new URL(process.env[key] || fallback);

    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error("Invalid origin");
    }

    if (
      process.env.NODE_ENV === "production" &&
      url.protocol !== "https:"
    ) {
      throw new Error("HTTPS is required");
    }

    return url.origin;
  } catch {
    throw new ApiError(
      503,
      `Invalid ${key} configuration.`,
    );
  }
}

// Gateway configuration
export function gatewayConfig() {
  const id = process.env.SSLCOMMERZ_STORE_ID?.trim();

  const password =
    process.env.SSLCOMMERZ_STORE_PASSWORD?.trim();

  if (!id || !password) {
    throw new ApiError(
      503,
      "Sandbox payment gateway is not configured.",
    );
  }

  return {
    id,
    password,

    apiUrl: getOrigin(
      "PUBLIC_API_URL",
      "http://localhost:5000",
    ),

    clientUrl: getOrigin(
      "CLIENT_URL",
      "http://localhost:3000",
    ),
  };
}

export function clientOrigin() {
  return getOrigin(
    "CLIENT_URL",
    "http://localhost:3000",
  );
}

// Development logging
function logGatewayError(
  reason: unknown,
  sensitiveValues: string[] = [],
) {
  if (process.env.NODE_ENV !== "development") {
    return;
  }

  let message =
    typeof reason === "string"
      ? reason
      : "No failure reason provided";

  for (const value of sensitiveValues) {
    if (value) {
      message = message
        .replaceAll(value, "[REDACTED]")
        .replaceAll(
          encodeURIComponent(value),
          "[REDACTED]",
        );
    }
  }

  message = message
    .replace(/https?:\/\/\S+/gi, "[URL REDACTED]")
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .slice(0, 255);

  console.error(
    "[SSLCommerz] Checkout rejected:",
    message,
  );
}

// Gateway HTTP request
async function requestJson(
  url: string,
  options: RequestInit = {},
): Promise<JsonRecord> {
  try {
    const response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(25000),
      redirect: "error",
      cache: "no-store",
    });

    if (!response.ok) {
      if (process.env.NODE_ENV === "development") {
        console.error(
          "[SSLCommerz] HTTP status:",
          response.status,
        );
      }

      throw new Error("Gateway request failed");
    }

    const data: unknown = await response.json();

    if (
      typeof data !== "object" ||
      data === null ||
      Array.isArray(data)
    ) {
      throw new Error("Invalid gateway response");
    }

    return data as JsonRecord;
  } catch {
    throw new ApiError(
      502,
      "Unable to contact SSLCommerz. Check payment status before retrying.",
    );
  }
}

// Validate gateway redirect URL
export function isGatewayUrl(value: string) {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      [
        "sandbox.sslcommerz.com",
        "sandbox-gw.sslcommerz.com",
      ].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

// Initialize payment session
export async function initializeGateway(input: {
  transactionId: string;
  amount: string;
  title: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postcode: string;
}) {
  const config = gatewayConfig();

  const callbacks =
    `${config.apiUrl}/api/payments/sslcommerz`;

  const form = new URLSearchParams({
    store_id: config.id,
    store_passwd: config.password,

    total_amount: input.amount,
    currency: "BDT",
    tran_id: input.transactionId,

    success_url: `${callbacks}/success`,
    fail_url: `${callbacks}/fail`,
    cancel_url: `${callbacks}/cancel`,
    ipn_url: `${callbacks}/ipn`,

    cus_name: input.name.slice(0, 50),
    cus_email: input.email,
    cus_add1: input.address,
    cus_city: input.city,
    cus_postcode: input.postcode,
    cus_country: "Bangladesh",
    cus_phone: input.phone,

    shipping_method: "NO",
    num_of_item: "1",

    product_name: input.title.slice(0, 200),
    product_category: "Education",
    product_profile: "non-physical-goods",

    emi_option: "0",
  });

  const result = await requestJson(
    `${BASE}/gwprocess/v4/api.php`,
    {
      method: "POST",

      headers: {
        "Content-Type":
          "application/x-www-form-urlencoded",
      },

      body: form,
    },
  );

  // Gateway rejected the session
  if (result.status === "FAILED") {
    if (process.env.NODE_ENV === "development") {
      const reason =
        typeof result.failedreason === "string"
          ? result.failedreason
          : "Unknown gateway error";

      console.error(
        "[SSLCommerz] Checkout rejected:",
        reason
          .replaceAll(config.password, "[REDACTED]")
          .replaceAll(config.id, "[REDACTED]")
          .replace(/[\r\n]/g, " ")
          .slice(0, 255),
      );
    }

    return { rejected: true as const };
  }
  // Validate the payment session response
  if (
    result.status !== "SUCCESS" ||
    typeof result.GatewayPageURL !== "string" ||
    !isGatewayUrl(result.GatewayPageURL)
  ) {
    if (process.env.NODE_ENV === "development") {
      console.error(
        "[SSLCommerz] Unexpected session response",
        {
          successful: result.status === "SUCCESS",

          hasGatewayUrl:
            typeof result.GatewayPageURL === "string",

          validGatewayUrl:
            typeof result.GatewayPageURL === "string" &&
            isGatewayUrl(result.GatewayPageURL),
        },
      );
    }

    throw new ApiError(
      502,
      "Unexpected gateway response. Check payment status before retrying.",
    );
  }

  if (process.env.NODE_ENV === "development") {
    console.info(
      "[SSLCommerz] Payment session created successfully.",
    );
  }

  return {
    rejected: false as const,
    url: result.GatewayPageURL,
  };
}

// Authenticated gateway verification request
async function authenticatedGet(
  path: string,
  parameters: Record<string, string>,
) {
  const { id, password } = gatewayConfig();

  const query = new URLSearchParams({
    ...parameters,

    store_id: id,
    store_passwd: password,
    v: "1",
    format: "json",
  });

  const data = await requestJson(
    `${BASE}${path}?${query}`,
  );

  if (data.APIConnect !== "DONE") {
    throw new ApiError(
      502,
      "Gateway could not verify this transaction.",
    );
  }

  return data;
}

// Validate successful gateway payment
export async function validateGatewayPayment(
  validationId: string,
) {
  return authenticatedGet(VALIDATION, {
    val_id: validationId,
  });
}

// Query payment using transaction ID
export async function queryGatewayPayment(
  transactionId: string,
) {
  const result = await authenticatedGet(QUERY, {
    tran_id: transactionId,
  });

  if (!Array.isArray(result.element)) {
    return [];
  }

  return result.element.filter(
    (item): item is JsonRecord =>
      !!item &&
      typeof item === "object" &&
      !Array.isArray(item) &&
      (item as JsonRecord).tran_id === transactionId,
  );
}