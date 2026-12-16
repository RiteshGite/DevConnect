import { useEffect, useState } from "react";
import { CheckCircle, Loader2 } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { addUser } from "../utils/userSlice";

const PaymentSuccess = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");

  const [verifying, setVerifying] = useState(true);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const verifyPayment = async () => {
      try {
        if (sessionId) {
          const res = await axios.post(
            `${BASE_URL}/payment/verify`,
            { sessionId },
            { withCredentials: true }
          );
          if (res.data?.user) {
            dispatch(addUser(res.data.user));
          }
          setVerified(true);
        } else {
          const res = await axios.get(`${BASE_URL}/profile/view`, {
            withCredentials: true,
          });
          if (res.data) {
            dispatch(addUser(res.data));
          }
          setVerified(true);
        }
      } catch (err) {
        console.error("Payment verification error:", err);
      } finally {
        setVerifying(false);
      }
    };

    verifyPayment();
  }, [sessionId, dispatch]);

  return (
    <div className="min-h-[calc(100dvh-var(--header-space))] flex items-center justify-center px-4 py-6">
      <div className="panel max-w-[420px] w-full text-center p-6">
        <div className="flex justify-center">
          <div className="bg-success/10 p-4 rounded-full">
            {verifying ? (
              <Loader2 className="w-14 h-14 text-primary animate-spin" />
            ) : (
              <CheckCircle className="w-14 h-14 text-success" />
            )}
          </div>
        </div>

        <h2 className="text-3xl font-bold mt-6 text-success">
          Payment Successful
        </h2>

        <p className="text-muted mt-3">
          Thank you for upgrading your <span className="font-semibold text-primary">DevConnect</span> membership.
        </p>

        <div className="bg-base-300 rounded-lg p-3 mt-5 text-sm text-muted">
          {verifying
            ? "Activating your membership, please wait..."
            : verified
            ? "Your membership is now active!"
            : "Your membership will be activated within a few seconds. Please don’t refresh the page."}
        </div>

        <button
          className="btn btn-primary w-full mt-6 rounded-xl shadow-md hover:shadow-lg transition-all duration-200"
          onClick={() => navigate("/profile")}
          disabled={verifying}
        >
          Go to Profile
        </button>

        <p className="text-xs text-muted mt-5">
          If your membership does not activate within 2 minutes, please contact support.
        </p>
      </div>
    </div>
  );
};

export default PaymentSuccess;
