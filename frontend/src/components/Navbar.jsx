import ThemeToggle from "./ThemeToggle";
import MemberAvatar from "./MemberAvatar";
import AIChatbot from "./AIChatbot";
import { Brand, LandingLinks } from "./Footer";
import { Link, useLocation, useMatch, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { removeUser } from "../utils/userSlice";
import { removefeed } from "../utils/feedSlice";
import { removeconnections } from "../utils/connectionSlice";
import { removeRequests } from "../utils/requestSlice";
import toast from "react-hot-toast";
import { useState } from "react";

import {
  Menu,
  Home,
  User,
  Users,
  MessagesSquare,
  Inbox,
  LogOut,
  Crown,
  Search,
  Sparkles,
  ClipboardList,
} from "lucide-react";

const Navbar = () => {
  const [searchText, setSearchText] = useState("");
  const user = useSelector((store) => store.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [mobileSearch, setMobileSearch] = useState(false);
  const onHome = useLocation().pathname === "/";
  const onLogin = useMatch("/login");
  const [expanded, setExpanded] = useState(false);

  const handleLogout = async () => {
    try {
      await axios.post(BASE_URL + "/logout", {}, { withCredentials: true });
      dispatch(removeUser());
      dispatch(removefeed());
      dispatch(removeconnections());
      dispatch(removeRequests());
      toast.success("Logged out successfully");
      navigate("/login", { replace: true });
    } catch (err) {
      console.error("Logout error:", err);
      toast.error("Logout failed");
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    navigate(`/search?query=${searchText}`);
    setSearchText("");
  };

  return (
    <nav aria-label="Main" className={`site-nav ${user ? "signed-in" : ""} ${expanded ? "expanded" : ""}`}>
      <Brand />
      {onHome && (
        <button className="menu-trigger" aria-label="Page navigation" aria-expanded={expanded}
          onClick={() => { setMobileSearch(false); setExpanded(!expanded); }}><Menu size={21} /></button>
      )}
      {onHome && (
        <div className="nav-links" onClick={() => setExpanded(false)}>
          <LandingLinks />
        </div>
      )}
      {onHome && <AIChatbot />}
      {user ? (
        <div className="account-tools flex items-center gap-3">
          <ThemeToggle />
          <button aria-label="Toggle user search" aria-expanded={mobileSearch} onClick={() => { setExpanded(false); setMobileSearch(!mobileSearch); }} className="btn btn-circle btn-ghost md:hidden"><Search size={19} /></button>
          <Link to="/requests" aria-label="Requests" className="btn btn-circle btn-ghost hidden md:flex"><Inbox size={18} /></Link>
          <Link to="/smart-matches" aria-label="Smart matches" className="btn btn-circle btn-ghost hidden md:flex"><Sparkles size={18} /></Link>
          <form
            onSubmit={handleSearch}
            className={`absolute inset-x-4 top-full items-center rounded-lg border border-line bg-base-100 px-3 md:inset-x-auto md:left-1/2 md:top-1/2 md:-translate-y-1/2 md:flex md:w-64 md:-translate-x-1/2 ${mobileSearch ? "flex" : "hidden"}`}
          >
            <Search size={16} className="mr-2 hidden text-muted md:block" />
            <input
              aria-label="Search users by name"
              enterKeyHint="search"
              type="text"
              placeholder="Search users by name"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="h-11 min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted"
            />
            <button type="submit" aria-label="Submit user search" className="btn btn-circle btn-ghost md:hidden"><Search size={18} /></button>
          </form>

          <div className="dropdown dropdown-end">
            <button
              type="button"
              aria-label="Open account menu"
              className="btn btn-ghost btn-circle"
            >
              <MemberAvatar user={user} compact />
            </button>

            {/* Dropdown */}
            <ul className="menu menu-sm max-h-[70dvh] flex-nowrap overflow-y-auto dropdown-content mt-3 w-52 rounded-xl bg-base-300 p-2 shadow-xl border border-line">
              <li>
                <Link
                  to="/feed"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Home size={16} className="mr-2" />
                  Feed
                </Link>
              </li>

              <li>
                <Link
                  to="/profile"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <User size={16} className="mr-2" />
                  Profile
                </Link>
              </li>

              <li>
                <Link
                  to="/connections"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Users size={16} className="mr-2" />
                  Connections
                </Link>
              </li>

              <li>
                <Link
                  to="/groups"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <MessagesSquare size={16} className="mr-2" />
                  Groups
                </Link>
              </li>

              <li>
                <Link
                  to="/board"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <ClipboardList size={16} className="mr-2" />
                  Board
                </Link>
              </li>

              <li>
                <Link
                  to="/requests"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Inbox size={16} className="mr-2" />
                  Requests
                </Link>
              </li>

              <li>
                <Link
                  to="/smart-matches"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Sparkles size={16} className="mr-2" />
                  Smart Matches
                </Link>
              </li>

              <li>
                <Link
                  to="/memberships"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Crown size={16} className="mr-2" />
                  Memberships
                </Link>
              </li>

              <li>
                <button
                  className="text-error hover:bg-error/10"
                  onClick={handleLogout}
                >
                  <LogOut size={16} className="mr-2" />
                  Logout
                </button>
              </li>
            </ul>
          </div>
        </div>
      ) : !onHome && (
        <div className="access-links">
          <ThemeToggle />
          {!onLogin && <Link to="/login" className="landing-button">Log in</Link>}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
