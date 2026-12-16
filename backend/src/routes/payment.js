const express = require("express");
const stripe = require("../config/stripe");
const { MEMBERSHIP_PLANS } = require("../utils/constants");
const Payment = require("../Models/payment");
const userauth = require("../middlewares/auth");
const User = require("../Models/User");

const paymentRouter = express.Router();

paymentRouter.post(
  "/payment/create-checkout-session",
  userauth,
  async (req, res) => {
    try {
        
      const user = await User.findById(req.user._id);

      console.log(user);


      if (user.membershipExpiry && user.membershipExpiry > new Date()) {
        return res.status(400).json({
          message: "You already have an active membership",
        });
      }

      const planType = req.body?.planType;
      const plan = MEMBERSHIP_PLANS[planType];

      if (!plan) {
        return res.status(400).json({
          message: "Invalid membership plan",
        });
      }

      const session = await stripe.checkout.sessions.create({
        //creating order
        mode: "payment",
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "inr",
              product_data: {
                name: plan.name,
                description: plan.description,
              },
              unit_amount: plan.price * 100,
            },
            quantity: 1,
          },
        ],
        success_url: `${process.env.FRONTEND_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.FRONTEND_URL}/payment-cancel`,
        metadata: {
          userId: req.user._id.toString(),
          membership_type: planType,
          durationInDays: plan.period.toString(),
        },
      });

      const payment = new Payment({
        userId: req.user._id,
        orderId: session.id,
        status: session.status,
        amount: session.amount_total / 100,
        currency: session.currency,
        receipt: session.payment_intent,
        notes: {
          firstName: req.user.firstName,
          lastName: req.user.lastName,
          emailId: req.user.emailId,
          membership_type: {
            ...plan, //object spread
          },
        },
      });

      const savePayment = await payment.save();

      return res.status(200).json({
        url: session.url,
        savePayment: savePayment,
      });
    } catch (error) {
      console.error("Stripe Checkout Error:", error);

      return res.status(500).json({
        message: "Failed to create checkout session",
        error: error.message,
      });
    }
  },
);

const activateSessionMembership = async (session) => {
  const planType = session?.metadata?.membership_type;
  const plan = MEMBERSHIP_PLANS[planType];
  if (!plan || session.payment_status !== "paid") return null;

  const durationInMonths = parseInt(plan.period, 10);
  const expiryDate = new Date();
  expiryDate.setMonth(expiryDate.getMonth() + durationInMonths);

  const updated = await Payment.findOneAndUpdate(
    { orderId: session.id, status: { $ne: "completed" } },
    {
      $set: {
        paymentId: session.payment_intent,
        status: "completed",
        "notes.expiryDate": expiryDate,
      },
    },
    { new: true },
  );

  if (updated) {
    const user = await User.findById(updated.userId);
    if (user) {
      user.membershipType = planType;
      user.membershipExpiry = expiryDate;
      await user.save();
    }
  }

  return User.findById(session.metadata?.userId).select("-password");
};

paymentRouter.post("/payment/verify", userauth, async (req, res) => {
  try {
    const sessionId = req.body?.sessionId;
    if (!sessionId) {
      return res.status(400).json({ message: "sessionId is required" });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.userId !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized payment session" });
    }

    if (session.payment_status !== "paid") {
      return res.status(400).json({
        message: "Payment not completed yet",
        paymentStatus: session.payment_status,
      });
    }

    const user =
      (await activateSessionMembership(session)) ||
      (await User.findById(req.user._id).select("-password"));

    return res.status(200).json({ success: true, user });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to verify payment",
      error: error.message,
    });
  }
});

paymentRouter.post("/payment/sync", userauth, async (req, res) => {
  try {
    const openPayments = await Payment.find({
      userId: req.user._id,
      status: "open",
    });

    for (const payment of openPayments) {
      try {
        const session = await stripe.checkout.sessions.retrieve(payment.orderId);
        if (session.payment_status === "paid") {
          await activateSessionMembership(session);
        } else if (session.status === "expired") {
          payment.status = "expired";
          await payment.save();
        }
      } catch (err) {
        console.error(`Failed to sync payment ${payment.orderId}:`, err.message);
      }
    }

    const user = await User.findById(req.user._id).select("-password");
    return res.status(200).json({ success: true, user });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to sync payments",
      error: error.message,
    });
  }
});

module.exports = paymentRouter;
