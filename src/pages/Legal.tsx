import { useEffect, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import Logo from "../components/Logo";
import "./Legal.css";

// Privacy policy and terms of service, written in plain language.
// Both are public pages, so Google's sign-in screen and the landing page can link to them.

const UPDATED = "9 December 2026";
const YEAR = new Date().getFullYear();
const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL ?? "").trim();

function Contact() {
  return SUPPORT_EMAIL ? (
    <a
      href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Privacy or terms question")}`}
    >
      {SUPPORT_EMAIL}
    </a>
  ) : (
    <>Help &amp; feedback inside SensoryLab</>
  );
}

type Section = { id: string; title: string; body: ReactNode };

function LegalPage({
  title,
  intro,
  summary,
  sections,
  other,
}: {
  title: string;
  intro: ReactNode;
  summary: string[];
  sections: Section[];
  other: { to: string; label: string };
}) {
  useEffect(() => {
    document.title = `${title} · SensoryLab`;
    window.scrollTo(0, 0);
  }, [title]);

  return (
    <div className="lg-shell">
      <header className="lg-top">
        <Link to="/" className="lg-brand" aria-label="SensoryLab home">
          <Logo size={30} />
          <span>SensoryLab</span>
        </Link>
        <nav aria-label="Legal">
          <NavLink to="/privacy">Privacy</NavLink>
          <NavLink to="/terms">Terms</NavLink>
          <Link to="/get-started" className="btn btn-primary lg-cta">
            Open SensoryLab
          </Link>
        </nav>
      </header>

      <main className="lg-main">
        <p className="lg-kicker">Last updated {UPDATED}</p>
        <h1>{title}</h1>
        <div className="lg-intro">{intro}</div>

        <aside className="lg-summary" aria-label="The short version">
          <h2>The short version</h2>
          <ul>
            {summary.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </aside>

        <nav className="lg-toc" aria-label="On this page">
          <h2>On this page</h2>
          <ol>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title}</a>
              </li>
            ))}
          </ol>
        </nav>

        {sections.map((s, i) => (
          <section key={s.id} id={s.id} className="lg-section">
            <h2>
              <span>{i + 1}.</span> {s.title}
            </h2>
            {s.body}
          </section>
        ))}

        <p className="lg-other">
          See also our <Link to={other.to}>{other.label}</Link>.
        </p>
      </main>

      <footer className="lg-foot">
        <span>© {YEAR} SensoryLab</span>
        <div>
          <Link to="/">Home</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </div>
      </footer>
    </div>
  );
}

/* ───────────────────────────── Privacy ───────────────────────────── */

export function Privacy() {
  const sections: Section[] = [
    {
      id: "who",
      title: "Who we are",
      body: (
        <>
          <p>
            SensoryLab is an online tool for running sensory evaluation (taste)
            panels: researchers set up a study, panelists answer on their own
            phones, and the results are calculated automatically. SensoryLab is
            built and run in Nigeria.
          </p>
          <p>
            In this policy, “we” means SensoryLab. “Researcher” means anyone
            with a SensoryLab account. “Panelist” means anyone who answers a
            study, usually by scanning a QR code. You can reach us at{" "}
            <Contact />.
          </p>
        </>
      ),
    },
    {
      id: "collect",
      title: "What we collect",
      body: (
        <>
          <h3>If you have a researcher account</h3>
          <ul>
            <li>
              <strong>Your profile:</strong> your name, email address, role
              (student, lecturer or company) and, if you add it, your school or
              company.
            </li>
            <li>
              <strong>Sign-in:</strong> your password, which is stored scrambled
              (hashed) so nobody can read it, not even us. If you choose
              “Continue with Google”, Google shares your name, email address and
              profile picture with us. We never see your Google password.
            </li>
            <li>
              <strong>Your studies:</strong> study titles, samples and their
              3-digit codes, questions, scales, settings, consent text, and the
              names and notes of any trained panelists you add.
            </li>
            <li>
              <strong>Your settings:</strong> for example your default scale,
              panel size and dark mode.
            </li>
            <li>
              <strong>Messages you send us:</strong> through Help &amp; feedback
              we receive your message, your email address, the page you sent it
              from and your device and browser type, so we can reply and fix
              problems.
            </li>
          </ul>

          <h3>If you are a panelist</h3>
          <p>
            Panelists don’t create an account, and we don’t ask for their name,
            email address or phone number. For each panelist we store:
          </p>
          <ul>
            <li>the time they agreed to take part (consent);</li>
            <li>their panelist number in that study (P1, P2 and so on);</li>
            <li>
              their age group and sex, only if the researcher chose to ask;
            </li>
            <li>their answers: scores, choices and any comments they type.</li>
          </ul>
          <p>
            For trained panels, the researcher may link answers to a panelist
            name they entered themselves.
          </p>

          <h3>Stored on your device</h3>
          <ul>
            <li>
              Researchers: your sign-in session and your light or dark mode
              choice.
            </li>
            <li>
              Panelists: answers in progress are kept on the phone until they
              reach our server, so nothing is lost on a weak network. They are
              cleared from the phone when the panelist finishes.
            </li>
          </ul>
          <p>
            We don’t use advertising or tracking cookies, and we don’t use
            analytics tools that follow you around.
          </p>

          <h3>Technical records</h3>
          <p>
            Like every website, our hosting and database providers keep
            short-term technical logs (such as IP address, browser type and time
            of request) to keep the service secure and working.
          </p>
        </>
      ),
    },
    {
      id: "use",
      title: "How we use it",
      body: (
        <>
          <ul>
            <li>to run your account and sign you in;</li>
            <li>
              to run your studies, collect answers and calculate your results;
            </li>
            <li>
              to send emails you need, such as confirming your email or
              resetting your password;
            </li>
            <li>to answer your messages and fix problems you report;</li>
            <li>to keep SensoryLab secure and stop misuse;</li>
            <li>
              to understand how SensoryLab is used through overall counts (for
              example, how many studies are live), so we can improve it.
            </li>
          </ul>
          <p>
            <strong>
              We do not sell, rent or trade your data, we don’t show ads, and we
              don’t use your studies or panel answers for our own research.
            </strong>
          </p>
        </>
      ),
    },
    {
      id: "basis",
      title: "Our legal reasons for using your data",
      body: (
        <>
          <p>Under the Nigeria Data Protection Act 2023, we rely on:</p>
          <ul>
            <li>
              <strong>Providing the service you asked for</strong>: we need your
              account details and studies to run SensoryLab for you.
            </li>
            <li>
              <strong>Consent</strong>: panelists agree before they start a
              study, and can stop at any time.
            </li>
            <li>
              <strong>Legitimate interests</strong>: keeping the service secure
              and improving it, in ways you would reasonably expect.
            </li>
            <li>
              <strong>Legal obligations</strong>: when the law requires us to
              keep or share information.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "share",
      title: "Who can see your data",
      body: (
        <>
          <ul>
            <li>
              <strong>You:</strong> each researcher can only see their own
              studies and the answers to them. Our database enforces this, so
              one researcher cannot open another’s studies.
            </li>
            <li>
              <strong>Panelists:</strong> see only the ballot they are
              answering. They cannot see anyone else’s answers or your results.
            </li>
            <li>
              <strong>The SensoryLab team:</strong> can see account details and
              overall usage to run the service and answer support requests. We
              only look inside a study’s answers when you ask us to, or when we
              must to fix a problem or keep the service safe.
            </li>
          </ul>
          <p>We use a small number of trusted providers to run SensoryLab:</p>
          <ul>
            <li>
              <strong>Supabase</strong>: our database and sign-in system, where
              accounts, studies and answers are stored.
            </li>
            <li>
              <strong>Vercel</strong>: hosts the SensoryLab website.
            </li>
            <li>
              <strong>Google</strong>: only if you choose “Continue with
              Google”, and to send our sign-in and password emails through
              Gmail.
            </li>
          </ul>
          <p>
            These providers may store data on servers outside Nigeria. They
            process it only to provide their service to us, and protect it with
            encryption and industry security standards.
          </p>
          <p>
            We will only share data with anyone else if the law requires it.
          </p>
        </>
      ),
    },
    {
      id: "researchers",
      title: "Researchers are responsible for their panels",
      body: (
        <>
          <p>
            When you run a study, you decide what to ask your panelists and what
            to do with their answers. That makes you responsible for your panel
            data, and SensoryLab handles it on your behalf. As a researcher you
            should:
          </p>
          <ul>
            <li>
              tell panelists what the study is about and get their informed
              consent (use the consent text);
            </li>
            <li>
              follow your institution’s or company’s ethics rules, including
              approval where it is required;
            </li>
            <li>
              only collect what you need: don’t ask consumer panelists for
              names, phone numbers or other details in comments or questions;
            </li>
            <li>keep any results you download (CSV or SPSS) safe.</li>
          </ul>
        </>
      ),
    },
    {
      id: "keep",
      title: "How long we keep it",
      body: (
        <>
          <ul>
            <li>
              <strong>Your account and studies</strong> are kept until you
              delete them. You can delete a study at any time, or your whole
              account in Settings.
            </li>
            <li>
              <strong>Deleting your account</strong> permanently removes your
              profile, all your studies, samples, codes, trained-panelist list
              and every panel answer. This cannot be undone, so export anything
              you need first.
            </li>
            <li>
              <strong>Messages you sent us</strong> are kept so we can follow
              up. When you delete your account, the link between the message and
              your account is removed, but the message and the email address in
              it stay. Ask us and we will delete them.
            </li>
            <li>
              <strong>Backups</strong> made by our database provider may hold
              deleted data for a short time before they are overwritten.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "security",
      title: "How we protect it",
      body: (
        <ul>
          <li>Everything travels over an encrypted connection (HTTPS).</li>
          <li>
            Database rules make sure each researcher can only reach their own
            studies.
          </li>
          <li>Panelists can submit answers but cannot read anyone’s data.</li>
          <li>Passwords are never stored in a readable form.</li>
          <li>
            If something goes wrong and your data is put at risk, we will tell
            you and the Nigeria Data Protection Commission as the law requires.
          </li>
        </ul>
      ),
    },
    {
      id: "rights",
      title: "Your rights",
      body: (
        <>
          <p>Under the Nigeria Data Protection Act 2023 you can:</p>
          <ul>
            <li>ask for a copy of the personal data we hold about you;</li>
            <li>
              correct anything that is wrong (you can edit your profile in
              Settings);
            </li>
            <li>
              ask us to delete your data (you can delete your account in
              Settings);
            </li>
            <li>
              get your data in a format you can reuse (you can export results as
              CSV or SPSS);
            </li>
            <li>object to how we use your data, or withdraw your consent;</li>
            <li>
              complain to the Nigeria Data Protection Commission at{" "}
              <a href="https://ndpc.gov.ng" target="_blank" rel="noreferrer">
                ndpc.gov.ng
              </a>
              .
            </li>
          </ul>
          <p>
            To use any of these rights, contact us at <Contact />. We aim to
            reply within 7 days. Panelists: because we don’t know who you are,
            please contact the researcher who ran your study first. They can
            find and remove your answers.
          </p>
        </>
      ),
    },
    {
      id: "children",
      title: "Children",
      body: (
        <p>
          Researcher accounts are for adults aged 18 and over. If a study
          includes panelists under 18, the researcher must get consent from a
          parent or guardian before they take part.
        </p>
      ),
    },
    {
      id: "changes",
      title: "Changes to this policy",
      body: (
        <p>
          If we change this policy, we will update the date at the top. If the
          change is important, we will tell researchers by email or inside
          SensoryLab before it takes effect.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact us",
      body: (
        <p>
          Questions about your data or this policy? Write to <Contact />.
        </p>
      ),
    },
  ];

  return (
    <LegalPage
      title="Privacy policy"
      intro={
        <p>
          This explains what information SensoryLab collects, why, who can see
          it, and what you can do about it. We have tried to keep it short and
          clear.
        </p>
      }
      summary={[
        "We only collect what we need to run your panels.",
        "Panelists don’t need an account, and we never ask for their name, email or phone number.",
        "Each researcher can only see their own studies. We never sell data or show ads.",
        "You can export your results and delete your account, with everything in it, at any time.",
      ]}
      sections={sections}
      other={{ to: "/terms", label: "terms of service" }}
    />
  );
}

/* ───────────────────────────── Terms ───────────────────────────── */

export function Terms() {
  const sections: Section[] = [
    {
      id: "agree",
      title: "Agreeing to these terms",
      body: (
        <p>
          These terms are the agreement between you and SensoryLab. By creating
          an account or using SensoryLab, you agree to them and to our{" "}
          <Link to="/privacy">privacy policy</Link>. If you use SensoryLab for a
          school or company, you confirm you are allowed to accept these terms
          for it.
        </p>
      ),
    },
    {
      id: "service",
      title: "The service",
      body: (
        <>
          <p>
            SensoryLab lets researchers create sensory evaluation studies, serve
            coded samples, collect answers from panelists on their phones and
            analyse the results.
          </p>
          <ul>
            <li>SensoryLab is free during early access.</li>
            <li>
              We may add paid plans later. We will tell you before that happens,
              and we will never charge you for anything you have already used.
            </li>
            <li>
              We keep improving SensoryLab, so features may change, be added or
              be removed.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "account",
      title: "Your account",
      body: (
        <ul>
          <li>You must be 18 or older to create an account.</li>
          <li>Give accurate details and keep them up to date.</li>
          <li>
            Keep your password safe. You are responsible for what happens in
            your account.
          </li>
          <li>
            Tell us straight away if you think someone else has used your
            account.
          </li>
        </ul>
      ),
    },
    {
      id: "panels",
      title: "Running panels safely and fairly",
      body: (
        <>
          <p>
            You are responsible for the studies you run and the samples you
            serve. In particular you must:
          </p>
          <ul>
            <li>
              <strong>Get informed consent</strong> from every panelist, and
              from a parent or guardian for anyone under 18.
            </li>
            <li>
              <strong>Follow ethics rules</strong> that apply to you, including
              getting approval where your institution or company requires it.
            </li>
            <li>
              <strong>Keep food safe:</strong> prepare and serve samples
              hygienically, tell panelists about every allergen, and don’t let
              anyone taste something that could harm them. SensoryLab does not
              check or approve your samples.
            </li>
            <li>
              <strong>Respect your panelists’ privacy:</strong> only collect
              what you need and keep any results you download safe.
            </li>
            <li>
              <strong>Follow the law</strong>, including the Nigeria Data
              Protection Act 2023.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "yours",
      title: "Your data stays yours",
      body: (
        <p>
          You own your studies, samples, questions and results. You give us
          permission to store and process them only so we can run SensoryLab for
          you. You can export your results at any time and delete them whenever
          you want.
        </p>
      ),
    },
    {
      id: "use",
      title: "What you must not do",
      body: (
        <ul>
          <li>use SensoryLab for anything illegal, harmful or misleading;</li>
          <li>
            try to reach other people’s accounts or data, or get around our
            security;
          </li>
          <li>
            overload, attack or copy the service, or collect data from it with
            automated tools;
          </li>
          <li>
            pretend to be someone else, or use SensoryLab to collect contact
            details for spam.
          </li>
        </ul>
      ),
    },
    {
      id: "results",
      title: "Results and statistics",
      body: (
        <p>
          SensoryLab calculates statistics such as means, ANOVA, Duncan’s and
          Tukey’s tests and discrimination test results automatically. We work
          hard to make them correct, but you are responsible for checking your
          results before you rely on them for a thesis, publication, product
          decision or regulatory submission.
        </p>
      ),
    },
    {
      id: "availability",
      title: "Availability",
      body: (
        <p>
          We aim to keep SensoryLab running at all times, but we can’t promise
          it will never be interrupted. Panel answers are saved on the
          panelist’s phone and sent when the connection returns. Keep your own
          export of any results that matter to you.
        </p>
      ),
    },
    {
      id: "ending",
      title: "Ending your use",
      body: (
        <p>
          You can stop using SensoryLab and delete your account at any time in
          Settings. We may suspend or close an account that breaks these terms
          or puts others at risk. Where we can, we will warn you first and give
          you a chance to export your data.
        </p>
      ),
    },
    {
      id: "liability",
      title: "Our responsibility to you",
      body: (
        <>
          <p>
            SensoryLab is provided “as is”. As far as the law allows, we are not
            responsible for indirect losses, lost data or profits, or for any
            harm caused by samples served in your studies. Our total
            responsibility to you for any claim is limited to the amount you
            paid us in the 12 months before the claim.
          </p>
          <p>
            Nothing in these terms limits rights you have by law that cannot be
            limited.
          </p>
        </>
      ),
    },
    {
      id: "changes",
      title: "Changes to these terms",
      body: (
        <p>
          If we change these terms, we will update the date at the top and tell
          you about important changes before they take effect. If you keep using
          SensoryLab after that, you accept the new terms.
        </p>
      ),
    },
    {
      id: "law",
      title: "Law",
      body: (
        <p>
          These terms are governed by the laws of the Federal Republic of
          Nigeria.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact us",
      body: (
        <p>
          Questions about these terms? Write to <Contact />.
        </p>
      ),
    },
  ];

  return (
    <LegalPage
      title="Terms of service"
      intro={<p>The rules for using SensoryLab, written in plain language.</p>}
      summary={[
        "SensoryLab is free during early access. We’ll tell you before anything changes.",
        "Your studies and results belong to you.",
        "You are responsible for panelist consent and for serving samples safely.",
        "Check your statistics before relying on them for important decisions.",
      ]}
      sections={sections}
      other={{ to: "/privacy", label: "privacy policy" }}
    />
  );
}
