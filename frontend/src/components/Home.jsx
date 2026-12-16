import { useState, useEffect, useRef } from "react";
import { ArrowRight, RotateCcw, ArrowDown, BookOpen, CalendarDays, CodeXml, Laptop, SendHorizontal, User, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import "./Home.css";

const people = [
  { name: "Ava Chen", role: "Full-stack developer", skills: ["React", "Node.js", "TypeScript"] },
  { name: "Rahul Mehta", role: "CS student", skills: ["Python", "Data Structures", "System Design"] },
  { name: "Emma Brooks", role: "Frontend developer", skills: ["React", "Tailwind CSS", "UI/UX"] },
  { name: "Daniel Okafor", role: "Backend developer", skills: ["Go", "Docker", "AWS"] },
];

const messages = [
  "Welcome, everyone! Let’s get started on the project plan. I’ll drop a quick outline here.",
  "Looks great! I can set up the backend and database today.",
  "I’ll take the UI and component setup. Want to sync later to split the tasks?",
];

const categories = [
  ["Team Project", <Laptop aria-hidden="true" />], ["Study Partner", <BookOpen aria-hidden="true" />], ["Interview Prep", <CalendarDays aria-hidden="true" />],
  ["Mentor", <User aria-hidden="true" />], ["Open Source", <CodeXml aria-hidden="true" />],
];

function Initials({ name }) {
  return <span className="initials" aria-hidden="true">{name.split(" ").map(part => part[0]).join("")}</span>;
}

function Skills({ skills }) {
  return <div className="sample-skills">{skills.map(skill => <span key={skill}>{skill}</span>)}</div>;
}

function Matches({ destination }) {
  const [skill, setSkill] = useState("All");
  const results = people.filter(person => skill === "All" || person.skills.includes(skill));
  return (
    <section id="smart-matches" className="story match-story">
      <div className="story-copy">
        <h2>Smart Matches</h2>
        <p>Find developers who share your skills. Pick a skill to see who fits, then connect to start a one-on-one chat.</p>
        <div className="filters" role="group" aria-label="Filter example matches">
          {["All", "React", "Python", "Go"].map(item => (
            <button key={item} aria-pressed={item === skill} onClick={() => setSkill(item)}>{item}</button>
          ))}
        </div>
      </div>
      <div className="preview matches">
        <header><h3>Developer matches</h3><span className="example">Example</span></header>
        <ul aria-live="polite" key={skill}>
          {results.map(person => (
            <li key={person.name}>
              <Initials name={person.name} />
              <div><strong>{person.name}</strong><p>{person.role}</p></div>
              <Skills skills={person.skills} />
              <Link className="landing-button" to={destination}>Connect</Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const projects = [
  ["Build a budgeting app together", "Looking for developers to build a budgeting app with React and a Node.js API.", ["React", "Node.js", "PostgreSQL"], 3],
  ["Learn Python together", "Let’s work through a data structures problem every Saturday.", ["Python", "Data Structures"], 1],
  ["Practice mock interviews", "Take turns interviewing each other on system design and algorithms.", ["System Design", "Algorithms"], 2],
  ["Review my Go API", "Looking for a mentor to review my first API and help me improve its tests.", ["Go", "Testing"], 1],
  ["Improve our docs site", "Help update the setup guide and add examples for new contributors.", ["Markdown", "Git"], 2],
];

function PostPreview({ destination }) {
  const [tab, setTab] = useState(0);
  const [title, description, skills, spots] = projects[tab];
  return (
    <div className="preview post-preview">
      <header><h3>Create a post</h3><span className="example">Example</span></header>
      <div className="categories">
        {categories.map(([label, icon], index) => <button key={label} aria-pressed={tab === index} onClick={() => setTab(index)}>{icon}{label}</button>)}
      </div>
      <strong>Title</strong>
      <p aria-live="polite">{title}</p>
      <strong>Description</strong>
      <p>{description}</p>
      <div className="post-fields">
        <div><strong>Skills</strong><Skills skills={skills} /></div>
        <div><strong>Open spots</strong><p>{spots}</p></div>
      </div>
      <Link className="landing-button" to={destination}>Post to DevConnect</Link>
    </div>
  );
}

function ChatPreview() {
  const [replay, setReplay] = useState(0);
  return (
    <div className="preview chat-preview">
      <header>
        <Users aria-hidden="true" />
        <div><h3>Budgeting App Team</h3><p>4 members</p></div>
        <span className="example">Example</span>
        <button aria-label="Replay example messages" onClick={() => setReplay(replay + 1)}><RotateCcw size={18} /></button>
      </header>
      <ul key={replay}>
        {messages.map((message, index) => (
          <li key={people[index].name}>
            <Initials name={people[index].name} />
            <div>
              <strong>{people[index].name}</strong>
              <small>{["10:24", "10:28", "10:32"][index]} AM</small>
              <p>{message}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="composer" aria-hidden="true"><span>Message Budgeting App Team…</span><SendHorizontal /></div>
    </div>
  );
}

function HeroArt() {
  const art = useRef(null);
  function tilt(event) {
    if (event.pointerType !== "mouse") return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - .5;
    const y = (event.clientY - rect.top) / rect.height - .5;
    art.current.style.transform = `perspective(900px) rotateY(${x * 14}deg) rotateX(${-y * 12}deg) scale(1.035)`;
  }
  return (
    <div className="station" onPointerMove={tilt} onPointerLeave={() => { art.current.style.transform = ""; }}>
      <div ref={art}><img src="/dev-station.webp" alt="A smiling retro computer and a cat in a space suit" width="1536" height="1024" /></div>
    </div>
  );
}

export default function Home() {
  const destination = useSelector(state => state.user ? "/feed" : "/login");
  const page = useRef(null);
  useEffect(() => {
    if (!window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: .12 });
    page.current.querySelectorAll(".story, .final-invite").forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return (
    <div className="landing" ref={page}>
      <div className="intro">
        <div className="hero-copy">
          <h1>Find your crew.<br /><span>Build together.</span></h1>
          <p>Meet developers who share your skills. Team up for a project, find a study partner, or practice for your next interview.</p>
          <div className="hero-actions">
            <Link to={destination} className="landing-button">Find your people <ArrowRight size={19} /></Link>
            <a href="#how-it-works">How it works <ArrowDown size={17} /></a>
          </div>
        </div>
        <HeroArt />
      </div>
      <Matches destination={destination} />
      <section id="how-it-works" className="story post-story">
        <PostPreview destination={destination} />
        <div className="story-copy">
          <h2>What are you<br /> working on?</h2>
          <p>Post your idea, choose the skills you need, and set the number of open spots. From a weekend project to an open source contribution, you decide who joins.</p>
        </div>
      </section>
      <section className="story chat-story">
        <div className="story-copy">
          <h2>From first hello<br /> to first commit.</h2>
          <p>Review applications and accept the people you want to work with. Everyone you accept joins a group chat where you can split tasks and share updates.</p>
        </div>
        <ChatPreview />
      </section>
      <section className="final-invite">
        <h2>Who will you build with?</h2>
        <Link to={destination} className="landing-button">Get started <ArrowRight size={19} /></Link>
      </section>
    </div>
  );
}
