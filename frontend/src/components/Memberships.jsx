import { tierIcons } from "../utils/tierIcons";
import { CheckCircle, Sparkles } from "lucide-react";
import { BASE_URL } from "../utils/constants";
import axios from "axios";
import toast from "react-hot-toast";
import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { addUser } from "../utils/userSlice";

const handleBuyClick = async (planType) => {
  try {
    const order = await axios.post(
      BASE_URL + "/payment/create-checkout-session",
      { planType },
      { withCredentials: true }
    );

    window.location.href = order.data.url;
  } catch (error) {
    toast.error(error.response?.data?.message || "Something went wrong");
  }
};

const plans = [
  {
    name: "Silver",
    icon: tierIcons.Silver,
    summary: "Better visibility & recognition",
    price: 499,
    months: 3,
    benefits: [
      "Silver Badge on Profile",
      "Higher Feed Priority than Free Users",
      "Membership Expiry Tracking",
    ],
    action: "Choose Silver",
  },
  {
    name: "Gold",
    icon: tierIcons.Gold,
    summary: "Maximum visibility & premium look",
    price: 999,
    months: 6,
    benefits: [
      "Gold Premium Badge",
      "Highest Feed Priority",
      "Membership Expiry Countdown",
      "Highlighted Premium Profile Card",
    ],
    action: "Go Gold",
  },
];

const Membership = () => {
  const user = useSelector((store) => store.user);
  const dispatch = useDispatch();

  useEffect(() => {
    const syncPayments = async () => {
      try {
        const res = await axios.post(
          `${BASE_URL}/payment/sync`,
          {},
          { withCredentials: true }
        );
        if (res.data?.user) {
          dispatch(addUser(res.data.user));
        }
      } catch {
        // Ignore sync errors if offline
      }
    };
    syncPayments();
  }, [dispatch]);

  const isActive =
    tierIcons[user?.membershipType] &&
    (!user.membershipExpiry || new Date(user.membershipExpiry) > new Date());

  if (isActive) {
    const Icon = tierIcons[user.membershipType];
    return (
      <div className="min-h-[calc(100dvh-var(--header-space))] flex items-center justify-center px-4">
        <div
          className="panel membership w-full max-w-md p-8 text-center"
          data-tier={user.membershipType}
        >
          <Icon className="membership-icon mx-auto mb-4" size={72} strokeWidth={1.7} />
          <h2 className="text-3xl mb-2">{user.membershipType} Membership</h2>
          <p className="inline-flex items-center gap-1.5 font-semibold">
            <CheckCircle size={17} /> Active
          </p>
          {user.membershipExpiry && (
            <p className="mt-6 pt-5 border-t border-current/20">
              Valid until <strong>{new Date(user.membershipExpiry).toDateString()}</strong>
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-var(--header-space))] py-8 flex items-center justify-center px-4">
      <div className="max-w-6xl w-full">

        {/* Heading */}
        <div className="text-center mb-12">
          <h1 className="text-3xl text-base-content">
            Upgrade Your <span className="text-accent">DevConnect</span>
          </h1>
          <p className="text-muted mt-3">
            Get more visibility & premium benefits.
          </p>
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

          {plans.map((plan) => {
            const { name, summary, price, months, benefits, action } = plan;
            return (
              <section
                key={name}
                data-tier={name}
                className="panel membership relative flex flex-col p-5 sm:p-7"
              >
                {name === "Gold" && (
                  <div className="membership-highlight absolute -top-4 right-6 px-4 py-1 rounded-full text-sm font-semibold flex items-center gap-1">
                    <Sparkles size={16} />
                    Most Popular
                  </div>
                )}
                <h2 className="text-2xl flex items-center gap-3 mb-2">
                  <plan.icon className="membership-icon shrink-0" />
                  {name} Membership
                </h2>
                <p className="mb-5">{summary}</p>
                <div className="mb-6">
                  <strong className="font-display text-4xl">₹{price}</strong>
                  <span> / {months} months</span>
                </div>
                <ul className="space-y-3 mb-8">
                  {benefits.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2">
                      <CheckCircle className="shrink-0 mt-0.5" size={19} />
                      {benefit}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => handleBuyClick(name)}
                  className="btn w-full mt-auto h-11"
                >
                  {action}
                </button>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Membership;
