import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateVerification, toPoisha } from "../src/modules/commerce/commerce.policy.ts";

const expected = { transactionId: "SE123", amount: "1250.50", currency: "BDT" };
const verified = {
  APIConnect: "DONE", status: "VALID", tran_id: expected.transactionId,
  val_id: "test-validation", amount: "1250.50", currency: "BDT",
  currency_type: "BDT", currency_amount: "1250.50", risk_level: "0",
};
const evaluate = changes => evaluateVerification(expected, {...verified, ...changes}, "test-validation");

test("valid exact sandbox payment passes", () => assert.equal(evaluate({}), "PAID"));
test("gateway VALIDATED is idempotently acceptable", () => assert.equal(evaluate({status:"VALIDATED"}), "PAID"));
test("different transaction is invalid", () => assert.equal(evaluate({tran_id:"other"}), "INVALID"));
test("different validation id is invalid", () => assert.equal(evaluate({val_id:"other"}), "INVALID"));
test("failed status cannot be paid", () => assert.equal(evaluate({status:"FAILED"}), "INVALID"));
test("failed gateway authentication cannot be paid", () => assert.equal(evaluate({APIConnect:"FAILED"}), "INVALID"));
test("amount mismatch requires review", () => assert.equal(evaluate({amount:"1250.51"}), "REVIEW"));
test("currency mismatch requires review", () => assert.equal(evaluate({currency:"USD"}), "REVIEW"));
test("foreign original currency requires review", () => assert.equal(evaluate({currency_type:"USD"}), "REVIEW"));
test("risk requires review", () => assert.equal(evaluate({risk_level:"1"}), "REVIEW"));
test("missing risk requires review", () => assert.equal(evaluate({risk_level:undefined}), "REVIEW"));
test("decimal comparison uses integer poisha", () => {
  assert.equal(toPoisha("10.10"), 1010n);
  assert.equal(toPoisha("10.1"), 1010n);
  assert.equal(toPoisha("10.001"), null);
  assert.equal(toPoisha("1e3"), null);
});
