import { tierIcons } from "../utils/tierIcons";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { useDispatch } from "react-redux";
import { removeonefeed } from "../utils/feedSlice";
import { Link } from "react-router-dom";

const UserCard = ({ data, onAction }) => {
  const dispatch = useDispatch();

  if (!data) return null;

  const {
    firstName,
    lastName,
    photoUrl,
    about,
    skills = [],
    gender,
    age,
    _id,
    membershipType,
    matchScore,
    relationship,
  } = data;

  const handleRequest = async (status, targetId) => {
    if (!targetId) return;
    try {
      await axios.post(
        BASE_URL + "/request/send/" + status + "/" + targetId,
        {},
        { withCredentials: true }
      );

      if (onAction) {
        onAction();
      } else {
        dispatch(removeonefeed(targetId));
      }
    } catch (err) {
      console.log(err);
    }
  };

  // 🔥 Dynamic match color
  const getMatchColor = (score) => {
    if (score >= 70) return "bg-success-soft text-success";
    if (score >= 40) return "bg-warning-soft text-warning";
    return "bg-error-soft text-error";
  };

  const Icon = tierIcons[membershipType];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[400px]">
      <div
        className="card panel profile-card relative w-full overflow-hidden"
        data-tier={membershipType}
      >
        {Icon && (
          <span className="premium-badge"><Icon size={16} /> {membershipType}</span>
        )}

        {/* 📸 Image Section */}
        <figure className="relative aspect-4/5 max-h-[360px]">
          <img
            src={photoUrl}
            alt={`${firstName} ${lastName}`}
            className="w-full h-full object-cover"
          />

          {/* 🔥 Match Score Overlay */}
          {matchScore !== undefined && (
            <div
              className={`absolute top-3 left-3 ${getMatchColor(
                matchScore
              )} font-mono text-xs font-medium px-4 py-1 rounded-full shadow-xl z-20`}
            >
              {matchScore}% Match
            </div>
          )}
          <figcaption className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 bg-base-100/95 px-5 py-3 text-xl font-semibold">
            {firstName} {lastName}
            {age && <div className="font-mono text-sm">{age}</div>}
          </figcaption>
        </figure>

        {/* 📝 Body */}
        <div className="card-body gap-3 p-5">
          {gender && (
            <p className="text-sm capitalize text-muted">{gender}</p>
          )}

          {about && <p className="line-clamp-3 text-sm text-muted">{about}</p>}

          {skills.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-4">
              {skills.map((skill, index) => (
                <span key={index} className="skill-chip">
                  {skill}
                </span>
              ))}
            </div>
          )}

          {/* 🔘 Buttons */}
          <div className="card-actions justify-between pt-4">
            {(relationship === undefined || relationship === "none") && _id && (
              <>
                <button
                  className="btn btn-outline btn-error flex-1"
                  onClick={() => handleRequest("ignored", _id)}
                >
                  Ignore
                </button>

                <button
                  className="btn btn-primary flex-1"
                  onClick={() => handleRequest("interested", _id)}
                >
                  Interested
                </button>
              </>
            )}

            {relationship === "connected" && (
              <Link to={`/chat/${_id}`} className="btn btn-primary">
                Message
              </Link>
            )}

            {relationship === "sent" && (
              <button className="btn btn-sm" disabled>
                Requested
              </button>
            )}

            {relationship === "received" && (
              <p className="text-sm text-muted">
                Sent you a request
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserCard;
