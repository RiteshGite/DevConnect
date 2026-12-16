import { FaGithub, FaLinkedin } from "react-icons/fa";

const Footer = () => (
  <footer className="border-t border-line bg-base-100">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 text-sm text-muted md:px-6">
      <img src="/DevLogo.png" alt="DevConnect" className="size-7 rounded-full" />
      <p className="mr-auto">© {new Date().getFullYear()} DevConnect</p>
      <a href="mailto:riteshgite2005@gmail.com" className="hover:text-accent">riteshgite2005@gmail.com</a>
      <a aria-label="GitHub" href="https://github.com/RiteshGite" target="_blank" rel="noreferrer" className="btn btn-circle btn-ghost"><FaGithub size={18} /></a>
      <a aria-label="LinkedIn" href="https://www.linkedin.com/in/ritesh-gite/" target="_blank" rel="noreferrer" className="btn btn-circle btn-ghost"><FaLinkedin size={18} /></a>
    </div>
  </footer>
);
export default Footer;
