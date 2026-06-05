const functions = require("firebase-functions");
const admin     = require("firebase-admin");
const axios     = require("axios");

admin.initializeApp();

exports.fetchRazorpayPayment = functions.https.onCall(async (data, context) => {

  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Must be logged in.");
  }

  const { paymentId, orderId } = data;

  if (!paymentId || !orderId) {
    throw new functions.https.HttpsError("invalid-argument", "paymentId and orderId required.");
  }

  // ✅ Read from .env file — no deprecated config()
  const KEY_ID     = process.env.RAZORPAY_KEY_ID;
  const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

  try {
    const rzpResponse = await axios.get(
      `https://api.razorpay.com/v1/payments/${paymentId}`,
      { auth: { username: KEY_ID, password: KEY_SECRET } }
    );

    const rzp    = rzpResponse.data;
    const method = rzp.method || "unknown";

    const paymentDetails = {
      paymentId:           rzp.id                  || paymentId,
      razorpayOrderId:     rzp.order_id            || "",
      orderId:             orderId,
      method:              method,
      status:              rzp.status              || "",
      captured:            rzp.captured            || false,
      amountPaise:         rzp.amount              || 0,
      amountRupees:        (rzp.amount || 0) / 100,
      currency:            rzp.currency            || "INR",
      razorpayFeePaise:    rzp.fee                 || 0,
      razorpayTaxPaise:    rzp.tax                 || 0,
      international:       rzp.international       || false,
      email:               rzp.email               || "",
      contact:             rzp.contact             || "",
      description:         rzp.description         || "",
      upiId:               rzp.vpa                 || "",
      upiTransactionId:    rzp.acquirer_data?.rrn  || "",
      cardId:              rzp.card?.id            || "",
      cardName:            rzp.card?.name          || "",
      cardNetwork:         rzp.card?.network       || "",
      cardIssuer:          rzp.card?.issuer        || "",
      cardLast4:           rzp.card?.last4         || "",
      cardType:            rzp.card?.type          || "",
      cardSubType:         rzp.card?.sub_type      || "",
      cardInternational:   rzp.card?.international || false,
      bank:                rzp.bank                || "",
      bankTransactionId:   rzp.acquirer_data?.bank_transaction_id || "",
      wallet:              rzp.wallet              || "",
      emiDuration:         rzp.emi?.duration       || 0,
      emiRate:             rzp.emi?.rate           || 0,
      razorpayRawResponse: rzp,
      fetchedByAdmin:      true,
      fetchedAt:           admin.firestore.FieldValue.serverTimestamp(),
    };

    const db = admin.firestore();

    await db.collection("payments").doc(paymentId)
      .set(paymentDetails, { merge: true });

    await db.collection("orders").doc(orderId).update({
      paymentMethod:           method,
      paymentCaptured:         paymentDetails.captured,
      bank:                    paymentDetails.bank,
      cardLast4:               paymentDetails.cardLast4,
      cardNetwork:             paymentDetails.cardNetwork,
      cardIssuer:              paymentDetails.cardIssuer,
      cardType:                paymentDetails.cardType,
      upiId:                   paymentDetails.upiId,
      upiTransactionId:        paymentDetails.upiTransactionId,
      wallet:                  paymentDetails.wallet,
      razorpayFeePaise:        paymentDetails.razorpayFeePaise,
      paymentDetailsFetched:   true,
      paymentDetailsFetchedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    await db.collection("orders").doc(orderId)
      .collection("payment").doc("details")
      .set(paymentDetails, { merge: true });

    return { success: true, data: paymentDetails };

  } catch (error) {
    console.error("Razorpay fetch error:", error?.response?.data || error.message);
    throw new functions.https.HttpsError(
      "internal",
      error?.response?.data?.error?.description || error.message
    );
  }
});