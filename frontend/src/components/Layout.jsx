import { Navigate, Outlet, useLocation } from "react-router-dom";
import BottomTabBar from "./BottomTabBar";
import Navbar from "./Navbar";
import Footer from "./Footer";
import axios from "axios";
import { useEffect, useState } from "react";
import { BASE_URL } from "../utils/constants";
import { useDispatch, useSelector } from "react-redux";
import { addUser } from "../utils/userSlice";


const Layout = () => {
  const dispatch = useDispatch();
  const user = useSelector((store) => store.user);
  const [checkingSession, setCheckingSession] = useState(!user);

  useEffect(() => {
    if (!checkingSession || user) return;
    let active = true;

    async function restoreSession() {
      try {
        const { data } = await axios.get(BASE_URL + "/profile/view", {
          withCredentials: true,
        });
        if (active && data) dispatch(addUser(data));
      } catch (error) {
        if (error.response?.status !== 401) console.error(error.message);
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    restoreSession();
    return () => { active = false; };
  }, [checkingSession, dispatch, user]);

  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "");
  if (path === "") {
    if (user) return <Navigate to="/feed" replace />;
    if (checkingSession) {
      return (
        <div className="min-h-dvh grid place-items-center">
          <span role="status" aria-label="Checking session" className="loading loading-spinner text-primary" />
        </div>
      );
    }
  }

  const isChat = path.startsWith("/chat/") || (/^\/groups\/[^/]+$/.test(path) && path !== "/groups/new");
  const showTabs = user && !isChat && path !== "/login";

  return (
    <div className="min-h-dvh bg-base-200">
      <Navbar />
      <main className={`pt-(--header-space) ${showTabs ? "pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0" : ""}`}>
        <Outlet />
      </main>
      {pathname === "/" && <Footer />}
      {showTabs && <BottomTabBar />}
    </div>
  );
};

export default Layout;

