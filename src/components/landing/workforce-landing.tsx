"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { MeelyLogo } from "@/components/brand/meely-logo";

const css = `
@import url('https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap');
.aw{--bg:#fafafa;--ink:#111111;--mute:#5f5f5c;--line:#e6e6e3;--card:#ffffff;--lime:#b6f56a;--lime-ink:#16280a;
--sans:'Geist',system-ui,-apple-system,'Segoe UI',sans-serif;--mono:'Geist Mono',ui-monospace,Menlo,monospace;
background:var(--bg);color:var(--ink);font-family:var(--sans);overflow-x:hidden;-webkit-font-smoothing:antialiased;min-height:100vh}
@media (prefers-color-scheme:dark){.aw{--bg:#101010;--ink:#f2f2f0;--mute:#a3a3a0;--line:#2a2a2a;--card:#1a1a1a}}
.aw *{box-sizing:border-box}
.aw a{color:inherit;text-decoration:none}
.aw :focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.aw .wrap{max-width:1040px;margin:0 auto;padding:0 24px}
.aw .rev{opacity:0;transform:translateY(18px);transition:opacity .7s ease,transform .7s cubic-bezier(.2,.7,.2,1)}
.aw .rev.show{opacity:1;transform:none}

.aw nav{position:sticky;top:0;z-index:20;display:flex;justify-content:center;padding-top:16px}
.aw .pill{display:flex;align-items:center;gap:26px;background:color-mix(in srgb,var(--card) 88%,transparent);backdrop-filter:blur(10px);border:1px solid var(--line);border-radius:12px;padding:6px 6px 6px 14px;box-shadow:0 0 0 4px color-mix(in srgb,var(--lime) 16%,transparent)}
.aw .logo{display:flex;align-items:center;gap:9px;font-weight:600;font-size:16px;letter-spacing:-.02em}
.aw .links{display:flex;gap:22px;font-size:13px;color:var(--mute);font-weight:500}
.aw .links a:hover{color:var(--ink)}
.aw .login{font-size:13px;font-weight:500;color:var(--mute)}
.aw .login:hover{color:var(--ink)}
.aw .btn{display:inline-flex;align-items:center;gap:7px;background:var(--lime);color:#0d0d0d;font:500 13px var(--sans);border:0;border-radius:8px;padding:10px 16px;cursor:pointer;transition:transform .15s}
.aw .btn:hover{transform:translateY(-1px)}
.aw .btn.ghost{background:transparent;color:var(--ink);border:1px solid var(--line)}
.aw .btn.big{padding:13px 24px;font-size:14px}

.aw .hero{text-align:center;padding:72px 0 24px}
.aw .eyebrow{display:inline-flex;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:99px;padding:6px 14px;font:500 11px var(--sans);color:var(--mute)}
.aw .eyebrow b{color:var(--ink);font-weight:600}
.aw h1{font-size:clamp(38px,6vw,62px);line-height:1.05;letter-spacing:-.035em;font-weight:500;margin:26px auto 20px;max-width:760px}
.aw h1 .hl{background:var(--lime);color:#0d0d0d;padding:0 .12em;border-radius:6px}
.aw .sub{font-size:17px;line-height:1.65;color:var(--mute);max-width:620px;margin:0 auto}
.aw .cta{display:flex;gap:12px;justify-content:center;margin-top:32px;flex-wrap:wrap}
.aw .note{margin-top:16px;font:400 11px var(--mono);color:var(--mute)}

.aw .window{margin:56px auto 0;max-width:940px;background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:0 40px 80px -40px rgba(0,0,0,.25);overflow:hidden;text-align:left}
.aw .dots{display:flex;align-items:center;gap:5px;padding:12px 16px;border-bottom:1px solid var(--line)}
.aw .dots i{width:8px;height:8px;border-radius:50%;background:var(--line)}
.aw .dots span{margin-left:10px;font:400 11px var(--mono);color:var(--mute)}
.aw .app{display:grid;grid-template-columns:190px 1fr;min-height:340px}
.aw .side{border-right:1px solid var(--line);padding:18px 12px;display:flex;flex-direction:column;gap:2px;font-size:13px}
.aw .side a{padding:8px 10px;border-radius:7px;color:var(--mute)}
.aw .side a.on{background:var(--lime);color:#0d0d0d;font-weight:500}
.aw .side .co{margin-top:auto;padding:10px;border-top:1px solid var(--line);font:400 10.5px var(--mono);color:var(--mute)}
.aw .main{padding:24px 28px}
.aw .main h3{margin:0;font-size:18px;font-weight:600;letter-spacing:-.02em}
.aw .main .goal{margin:6px 0 18px;font:400 11px var(--mono);color:var(--mute)}
.aw .row{display:flex;gap:12px;padding:13px 0;border-bottom:1px solid var(--line);align-items:flex-start}
.aw .ava{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-weight:600;font-size:13px;color:#fff}
.aw .row p{margin:0;font-size:14px;line-height:1.5}
.aw .row small{display:block;font:400 10px var(--mono);color:var(--mute);margin-top:3px;letter-spacing:.02em;text-transform:uppercase}
.aw .proposal{margin-top:18px;border:1px solid var(--line);border-radius:12px;padding:16px 18px;background:color-mix(in srgb,var(--lime) 10%,var(--card))}
.aw .proposal h4{margin:0 0 8px;font-size:14px;font-weight:600}
.aw .proposal ul{margin:0 0 14px;padding-left:17px;font-size:13px;color:var(--mute);line-height:1.7}
.aw .proposal .acts{display:flex;gap:10px;flex-wrap:wrap}
.aw .proposal .acts a{font-size:12px;font-weight:500;padding:8px 14px;border-radius:7px}
.aw .proposal .acts .ok{background:var(--ink);color:var(--bg)}
.aw .proposal .acts .ko{border:1px solid var(--line);color:var(--ink)}

.aw section.block{padding:96px 0 0}
.aw .kicker{font:500 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--mute);text-align:center}
.aw h2{font-size:clamp(28px,4.5vw,40px);line-height:1.12;letter-spacing:-.03em;font-weight:500;margin:14px auto 14px;text-align:center;max-width:640px}
.aw .lead{text-align:center;color:var(--mute);font-size:16px;line-height:1.65;max-width:580px;margin:0 auto}

.aw .flow{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;margin-top:44px}
.aw .step{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 16px;font-size:13px;font-weight:500}
.aw .step.hot{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.aw .arr{color:var(--mute);font-size:13px}

.aw .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:16px;margin-top:44px}
.aw .agent{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:26px;transition:border-color .2s,transform .2s}
.aw .agent:hover{border-color:color-mix(in srgb,var(--ink) 35%,transparent);transform:translateY(-2px)}
.aw .agent .head{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.aw .agent .ava{width:42px;height:42px;font-size:16px}
.aw .agent h3{margin:0;font-size:17px;font-weight:600}
.aw .agent .role{font:400 10.5px var(--mono);color:var(--mute);text-transform:uppercase;letter-spacing:.06em}
.aw .agent p{margin:0 0 14px;font-size:14px;line-height:1.6;color:var(--mute)}
.aw .agent ul{margin:0;padding-left:17px;font-size:13px;line-height:1.8;color:var(--mute)}
.aw .agent .go{display:inline-block;margin-top:16px;font-size:13px;font-weight:500;border-bottom:1px solid var(--lime)}

.aw .tabs{display:flex;gap:8px;justify-content:center;margin-top:40px;flex-wrap:wrap}
.aw .tab{border:1px solid var(--line);background:var(--card);color:var(--mute);border-radius:99px;padding:9px 18px;font:500 13px var(--sans);cursor:pointer}
.aw .tab.on{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.aw .panel{margin:22px auto 0;max-width:760px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:30px}
.aw .panel h3{margin:0 0 10px;font-size:19px;font-weight:600;letter-spacing:-.01em}
.aw .panel p{margin:0 0 16px;color:var(--mute);font-size:15px;line-height:1.65}
.aw .panel ul{margin:0;padding-left:18px;font-size:14px;line-height:1.9;color:var(--mute)}

.aw .pipe{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:40px}
.aw .st{font:400 11px var(--mono);border:1px solid var(--line);background:var(--card);border-radius:8px;padding:7px 11px;color:var(--mute)}
.aw .st.hot{background:var(--lime);border-color:var(--lime);color:#0d0d0d;font-weight:500}
.aw .duo{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px}
.aw .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:26px}
.aw .card h3{margin:0 0 12px;font-size:16px;font-weight:600}
.aw .card ul{margin:0;padding-left:17px;font-size:14px;line-height:1.9;color:var(--mute)}
.aw .card .tag{display:inline-block;font:500 10px var(--mono);letter-spacing:.08em;text-transform:uppercase;border:1px solid var(--line);border-radius:6px;padding:3px 8px;margin-bottom:14px;color:var(--mute)}
.aw .card .tag.gate{border-color:var(--ink);color:var(--ink)}

.aw .principles{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:44px}
.aw .pr{border-top:2px solid var(--ink);padding-top:16px}
.aw .pr b{display:block;font-size:15px;margin-bottom:8px}
.aw .pr p{margin:0;font-size:13px;line-height:1.65;color:var(--mute)}
.aw .pr .n{font:400 10px var(--mono);color:var(--mute);display:block;margin-bottom:8px}

.aw .final{margin:110px auto 0;background:var(--ink);color:var(--bg);border-radius:20px;padding:64px 32px;text-align:center}
.aw .final h2{color:var(--bg);margin-top:0}
.aw .final p{color:color-mix(in srgb,var(--bg) 65%,transparent);max-width:520px;margin:0 auto 28px;line-height:1.65;font-size:15px}
.aw footer{padding:44px 0 56px;display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;font-size:12px;color:var(--mute)}
.aw footer .fnav{display:flex;gap:20px}
@media(max-width:760px){.aw .grid,.aw .duo,.aw .principles{grid-template-columns:1fr}.aw .app{grid-template-columns:1fr}.aw .side{display:none}.aw .links{display:none}.aw .main{padding:20px}}
@media(prefers-reduced-motion:reduce){.aw *{animation:none!important;transition:none!important}.aw .rev{opacity:1!important;transform:none!important}}
`;

const Arrow = () => (
  <svg width="11" height="11" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M1 5h8M5.5 1.5 9 5 5.5 8.5" />
  </svg>
);

const Logo = () => (
  <MeelyLogo size="xs" className="logo" />
);

const AGENTS = [
  {
    slug: "mira",
    name: "Mira",
    role: "Marketing & Communication",
    color: "#7c5cff",
    desc: "Elle construit la marque et le calendrier éditorial, puis ajuste les campagnes à partir des résultats réels.",
    items: ["Stratégie marketing & positionnement", "Création de contenu, réseaux sociaux", "Analyse des campagnes"],
  },
  {
    slug: "nadiya",
    name: "Nadiya",
    role: "Finance & Comptabilité",
    color: "#149a6c",
    desc: "Elle suit chaque euro : factures, dépenses, revenus et trésorerie, avec des chiffres traçables — jamais d’approximations inventées.",
    items: ["Facturation & suivi des dépenses", "Revenus, budget & trésorerie", "Reporting financier"],
  },
  {
    slug: "adam",
    name: "Adam",
    role: "Ventes & Développement",
    color: "#2b6cb0",
    desc: "Il recherche et qualifie les prospects, structure le pipeline et prépare des propositions commerciales solides.",
    items: ["Recherche & qualification de prospects", "Stratégie commerciale", "Propositions & suivi client"],
  },
  {
    slug: "samir",
    name: "Samir",
    role: "Opérations & Administration",
    color: "#b7791f",
    desc: "Il organise le travail quotidien : tâches, échéances et coordination, pour que rien ne glisse.",
    items: ["Organisation des tâches & priorités", "Suivi des échéances", "Coordination opérationnelle"],
  },
];

const BOARDROOM_TABS = [
  {
    label: "1. Analyse indépendante",
    title: "Chaque agent analyse depuis son expertise",
    text: "Avant toute discussion, Mira, Nadiya, Adam et Samir étudient votre idée sous leur angle : opportunité marketing, contrainte budgétaire, potentiel commercial, faisabilité opérationnelle.",
    items: ["Contexte entreprise récupéré automatiquement", "Faits vérifiés, hypothèses signalées comme telles", "Recommandations argumentées par département"],
  },
  {
    label: "2. Discussion interne",
    title: "Ils se confrontent, puis convergent",
    text: "Les agents échangent des messages structurés : demandes d’information, analyses partagées, remises en question. Les contradictions sont détectées et arbitrées par l’orchestrateur — pas de conversation incontrôlée.",
    items: ["Chaque agent peut challenger une proposition", "Conflits marketing / finance / ops identifiés", "Révisions demandées jusqu’à convergence"],
  },
  {
    label: "3. Décision du CEO",
    title: "Vous gardez le dernier mot",
    text: "L’orchestrateur consolide une proposition unique. Vous approuvez, rejetez ou demandez des modifications — puis seulement, les missions d’exécution sont créées.",
    items: ["Proposition unifiée, prête à décider", "Intervention possible à tout moment", "Traçabilité complète de la décision"],
  },
];

const FLOW = ["Idée", "Compréhension", "Contexte", "Collaboration", "Décision", "Approbation CEO", "Exécution", "Résultats"];

const MISSION_STEPS = ["Créée", "Compréhension", "Contexte", "Planification", "Assignée", "En cours", "Revue", "Approbation", "Exécution", "Terminée"];

const BOARDROOM_FEED = [
  { name: "Mira", color: "#7c5cff", dept: "Marketing", text: "Calendrier de contenu prêt en 3 semaines, angle « lancement local » validé par les premiers retours." },
  { name: "Nadiya", color: "#149a6c", dept: "Finance", text: "Budget campagne maîtrisé à 4 800 € sur le trimestre, trésorerie préservée. Marge estimée : +6 points." },
  { name: "Adam", color: "#2b6cb0", dept: "Ventes", text: "12 prospects qualifiés dans le pipeline, 4 rendez-vous déjà pris pour la semaine prochaine." },
  { name: "Samir", color: "#b7791f", dept: "Opérations", text: "Stock et délais confirmés : livraison possible sous 10 jours, sans tension sur l’équipe." },
];

export default function WorkforceLanding() {
  const [tab, setTab] = useState(0);

  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>(".aw .rev");
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("show"); io.unobserve(e.target); } }),
      { threshold: 0.12 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const active = BOARDROOM_TABS[tab];

  return (
    <div className="aw">
      <style>{css}</style>

      <nav>
        <div className="pill">
          <Logo />
          <span className="links">
            <a href="#agents">Agents</a>
            <a href="#boardroom">Boardroom</a>
            <a href="#missions">Missions</a>
            <a href="#connaissance">Connaissance</a>
          </span>
          <Link className="login" href="/login">Se connecter</Link>
          <Link className="btn" href="/signup">Commencer <Arrow /></Link>
        </div>
      </nav>

      <main className="wrap">
        <section className="hero">
          <div className="eyebrow">Plateforme workforce IA <b>· pour entrepreneurs & PME</b></div>
          <h1>Vous pilotez l’entreprise. <span className="hl">Une équipe d’IA exécute.</span></h1>
          <p className="sub">
            Meely réunit quatre employés IA spécialisés — marketing, finance, ventes,
            opérations — qui connaissent votre entreprise, collaborent entre eux et n’agissent
            qu’avec votre accord sur ce qui compte.
          </p>
          <div className="cta">
            <Link className="btn big" href="/signup">Créer mon entreprise <Arrow /></Link>
            <a className="btn big ghost" href="#agents">Découvrir les agents</a>
          </div>
          <p className="note">Human-led · Traçable · Approbation CEO sur les actions sensibles</p>

          <div className="window rev">
            <div className="dots"><i /><i /><i /><span>app.ai-workforce / boardroom</span></div>
            <div className="app">
              <aside className="side">
                <Link href="/dashboard">Dashboard</Link>
                <Link href="/agents">Agents</Link>
                <Link href="/boardroom" className="on">AI Boardroom</Link>
                <Link href="/missions">Missions</Link>
                <div className="co">Entreprise<br />Mon espace CEO</div>
              </aside>
              <div className="main">
                <h3>Boardroom — Lancer la gamme printemps</h3>
                <p className="goal">Session collective · 4 agents · proposition en consolidation</p>
                {BOARDROOM_FEED.map((m) => (
                  <div className="row" key={m.name}>
                    <span className="ava" style={{ background: m.color }}>{m.name[0]}</span>
                    <p>{m.text}<small>{m.name} · {m.dept}</small></p>
                  </div>
                ))}
                <div className="proposal">
                  <h4>Proposition consolidée de l’orchestrateur</h4>
                  <ul>
                    <li>Lancement en 3 semaines, budget plafonné à 4 800 €</li>
                    <li>Pipeline commercial déjà amorcé : 12 prospects qualifiés</li>
                    <li>Aucun impact trésorerie ni délai au-delà de 10 jours</li>
                  </ul>
                  <div className="acts">
                    <Link className="ok" href="/boardroom">Approuver et créer les missions</Link>
                    <Link className="ko" href="/boardroom">Demander une modification</Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="block rev" id="processus">
          <p className="kicker">Le parcours</p>
          <h2>De l’idée au résultat,<br />un flux maîtrisé</h2>
          <p className="lead">Pas une collection de chatbots : une organisation. Chaque étape est structurée, vérifiable et supervisée par l’orchestrateur.</p>
          <div className="flow">
            {FLOW.map((s, i) => (
              <React.Fragment key={s}>
                {i > 0 && <span className="arr">→</span>}
                <span className={s === "Approbation CEO" ? "step hot" : "step"}>{s}</span>
              </React.Fragment>
            ))}
          </div>
        </section>

        <section className="block" id="agents">
          <div className="rev">
            <p className="kicker">Votre équipe</p>
            <h2>Quatre experts,<br />un moteur commun</h2>
            <p className="lead">Chaque agent a son rôle, ses responsabilités, sa mémoire et ses permissions propres — sur une infrastructure partagée.</p>
          </div>
          <div className="grid">
            {AGENTS.map((a) => (
              <article className="agent rev" key={a.slug}>
                <div className="head">
                  <AgentAvatar slug={a.slug} name={a.name} size="md" className="size-[42px] rounded-xl" />
                  <div>
                    <h3>{a.name}</h3>
                    <span className="role">{a.role}</span>
                  </div>
                </div>
                <p>{a.desc}</p>
                <ul>{a.items.map((it) => <li key={it}>{it}</li>)}</ul>
                <a className="go" href={`/agents/${a.slug}`}>Voir la fiche de {a.name} →</a>
              </article>
            ))}
          </div>
        </section>

        <section className="block" id="boardroom">
          <div className="rev">
            <p className="kicker">AI Boardroom</p>
            <h2>Une décision collective,<br />structurée comme un vrai comité</h2>
            <p className="lead">Votre idée est analysée sous tous les angles, débattue entre départements, puis soumise à votre validation.</p>
          </div>
          <div className="tabs rev" role="tablist" aria-label="Étapes du Boardroom">
            {BOARDROOM_TABS.map((t, i) => (
              <button key={t.label} type="button" role="tab" aria-selected={tab === i} className={tab === i ? "tab on" : "tab"} onClick={() => setTab(i)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="panel rev" role="tabpanel">
            <h3>{active.title}</h3>
            <p>{active.text}</p>
            <ul>{active.items.map((it) => <li key={it}>{it}</li>)}</ul>
          </div>
        </section>

        <section className="block" id="missions">
          <div className="rev">
            <p className="kicker">Missions & approbations</p>
            <h2>Autonomes sur l’interne.<br />Contrôlés sur le sensible.</h2>
            <p className="lead">Les missions suivent un cycle de vie persistant — elles survivent aux redémarrages et peuvent être reprises à tout moment.</p>
          </div>
          <div className="pipe rev">
            {MISSION_STEPS.map((s) => (
              <span key={s} className={s === "Approbation" ? "st hot" : "st"}>{s}</span>
            ))}
          </div>
          <div className="duo">
            <div className="card rev">
              <span className="tag">Autonome</span>
              <h3>Actions internes autorisées</h3>
              <ul>
                <li>Créer rapports et calendriers marketing</li>
                <li>Analyser factures, dépenses et budgets</li>
                <li>Préparer propositions commerciales</li>
                <li>Organiser tâches et échéances</li>
              </ul>
            </div>
            <div className="card rev">
              <span className="tag gate">Votre accord requis</span>
              <h3>Actions sensibles</h3>
              <ul>
                <li>Envoyer des messages aux clients</li>
                <li>Publier du contenu, dépenser en publicité</li>
                <li>Effectuer des paiements, signer des contrats</li>
                <li>Supprimer des enregistrements importants</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="block" id="connaissance">
          <div className="rev">
            <p className="kicker">Connaissance & mémoire</p>
            <h2>Vos agents connaissent<br />votre entreprise</h2>
            <p className="lead">Profil, produits, prix, clients, finances, décisions passées : une mémoire d’entreprise partagée selon les permissions, jamais remplacée par des suppositions.</p>
          </div>
          <div className="principles">
            <div className="pr rev"><span className="n">01</span><b>Human-led</b><p>L’entrepreneur reste le décideur final, à chaque étape sensible.</p></div>
            <div className="pr rev"><span className="n">02</span><b>Traçable</b><p>Qui a fait quoi, quand, et sur quelle preuve : tout est journalisé.</p></div>
            <div className="pr rev"><span className="n">03</span><b>Vérifiable</b><p>Faits, hypothèses et recommandations sont toujours distingués.</p></div>
            <div className="pr rev"><span className="n">04</span><b>Extensible</b><p>Nouveaux départements, agents et outils s’ajoutent sans refonte.</p></div>
          </div>
        </section>

        <div className="final rev">
          <h2>Donnez la vision.<br />Recevez l’exécution.</h2>
          <p>Créez votre entreprise, laissez l’orchestrateur la comprendre, puis confiez vos objectifs à une équipe qui collabore — et qui vous demande toujours avant d’agir pour de vrai.</p>
          <Link className="btn big" href="/signup">Commencer maintenant <Arrow /></Link>
        </div>

        <footer>
          <span>Meely — l’entrepreneur fournit la vision, son équipe IA fournit l’expertise.</span>
          <span className="fnav">
            <a href="#agents">Agents</a>
            <a href="#boardroom">Boardroom</a>
            <a href="#missions">Missions</a>
            <a href="/dashboard">Dashboard</a>
          </span>
        </footer>
      </main>
    </div>
  );
}
