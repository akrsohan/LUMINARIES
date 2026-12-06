import { Link } from 'react-router-dom';
export default function NotFoundPage() {
  return <section className="not-found"><span className="brand-serif">LUMINARIES</span><p className="hero-greeting">404 · PAGE NOT FOUND</p><h1 className="hero-title">This page is not here.</h1><p className="hero-desc">The address may be incorrect, or the page may have moved.</p><Link className="btn-solid-sm" to="/dashboard">Back to Explore</Link></section>;
}
