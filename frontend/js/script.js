/* ==========================================================
   PrepWise — Shared front-end behaviour
   Now wired to the PrepWise backend API (js/api.js / window.PrepWiseAPI).
   Auth, AI chat, CBT live exams, gamification, blog, pricing checkout,
   contact form and all four dashboards call the real API when reachable.
   If the API is unreachable or the visitor isn't logged in, most public
   pages fall back to their original offline/demo behaviour so the site
   still works as a marketing preview.
   ========================================================== */
(function(){
  "use strict";

  /* ---------- Theme (light/dark) ---------- */
  const THEME_KEY = "prepwise-theme";
  function applyTheme(t){
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(THEME_KEY, t);
    document.querySelectorAll(".theme-toggle").forEach(function(btn){
      btn.textContent = t === "dark" ? "☀️" : "🌙";
      btn.setAttribute("aria-label", t === "dark" ? "Switch to light mode" : "Switch to dark mode");
    });
  }
  function initTheme(){
    const saved = localStorage.getItem(THEME_KEY) ||
      (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    applyTheme(saved);
    document.addEventListener("click", function(e){
      if(e.target.closest(".theme-toggle")){
        const current = document.documentElement.getAttribute("data-theme");
        applyTheme(current === "dark" ? "light" : "dark");
      }
    });
  }

  /* ---------- Font size (accessibility) ---------- */
  function initFontSize(){
    const KEY = "prepwise-fontscale";
    const saved = localStorage.getItem(KEY);
    if(saved) document.documentElement.style.fontSize = saved;
    document.addEventListener("click", function(e){
      const btn = e.target.closest("[data-font]");
      if(!btn) return;
      const dir = btn.getAttribute("data-font");
      const base = parseFloat(getComputedStyle(document.documentElement).fontSize);
      let next = base;
      if(dir === "inc") next = Math.min(base + 1, 20);
      if(dir === "dec") next = Math.max(base - 1, 13);
      if(dir === "reset") next = 16;
      document.documentElement.style.fontSize = next + "px";
      localStorage.setItem(KEY, next + "px");
    });
  }

  /* ---------- Header/footer ----------
     As of the build-includes.js step, the header and footer markup is
     inlined directly into every page (between <!-- BEGIN:header --> /
     <!-- END:header --> markers) so the site works even opened directly
     as a file:// page, with zero network requests. This function just
     confirms that; if a page was hand-edited and still has an empty
     #site-header-mount / #site-footer-mount div (no inlined markup), it
     falls back to fetching partials/*.html at runtime, same as before —
     handy for local editing before re-running `node build-includes.js`,
     but requires the page to be served over http(s), not opened as a file.
     ---------------------------------------------------------------- */
  function loadPartials(){
    const headerMount = document.getElementById("site-header-mount");
    const footerMount = document.getElementById("site-footer-mount");
    const needsHeaderFetch = headerMount && !headerMount.innerHTML.trim() && !document.querySelector(".site-header");
    const needsFooterFetch = footerMount && !footerMount.innerHTML.trim() && !document.querySelector(".site-footer");

    if(!needsHeaderFetch && !needsFooterFetch) return Promise.resolve();

    const jobs = [];
    if(needsHeaderFetch) jobs.push(fetch("partials/header.html").then(function(r){return r.text();}).then(function(html){ headerMount.innerHTML = html; }));
    if(needsFooterFetch) jobs.push(fetch("partials/footer.html").then(function(r){return r.text();}).then(function(html){ footerMount.innerHTML = html; }));
    return Promise.all(jobs).catch(function(){ /* fail silently: page still usable */ });
  }

  function wireNav(){
    // Active link highlight
    const path = (location.pathname.split("/").pop() || "index.html");
    document.querySelectorAll(".nav-links a[href], .mobile-panel a[href]").forEach(function(a){
      const href = a.getAttribute("href");
      if(href === path || (path === "" && href === "index.html")) a.classList.add("active");
    });

    // Mobile burger
    const burger = document.querySelector(".nav-burger");
    const mpanel = document.querySelector(".mobile-panel");
    if(burger && mpanel){
      burger.addEventListener("click", function(){
        mpanel.classList.toggle("open");
        burger.setAttribute("aria-expanded", mpanel.classList.contains("open"));
      });
    }

    // Mega menu (hover + click for touch)
    document.querySelectorAll("[data-mega-trigger]").forEach(function(trigger){
      const id = trigger.getAttribute("data-mega-trigger");
      const mega = document.getElementById(id);
      if(!mega) return;
      trigger.addEventListener("click", function(e){
        e.preventDefault();
        mega.classList.toggle("open");
      });
      document.addEventListener("click", function(e){
        if(!trigger.contains(e.target) && !mega.contains(e.target)) mega.classList.remove("open");
      });
    });
  }

  /* ---------------- Auth state (nav guest/user toggle) ---------------- */
  const DASHBOARD_BY_ROLE = {
    STUDENT: "student-dashboard.html",
    PARENT: "parent-dashboard.html",
    TEACHER: "teacher-dashboard.html",
    SCHOOL_ADMIN: "school-dashboard.html",
    ADMIN: "student-dashboard.html"
  };

  function initials(user){
    if(!user) return "··";
    const a = (user.firstName || "").charAt(0);
    const b = (user.lastName || "").charAt(0);
    return (a + b).toUpperCase() || "··";
  }

  function applyAuthState(){
    const api = window.PrepWiseAPI;
    if(!api) return;
    const loggedIn = api.isLoggedIn();
    const user = api.getUser();

    document.querySelectorAll('[data-auth-state="guest"]').forEach(function(el){
      el.style.display = loggedIn ? "none" : "";
    });
    document.querySelectorAll('[data-auth-state="user"]').forEach(function(el){
      el.style.display = loggedIn ? "" : "none";
    });

    if(loggedIn && user){
      document.querySelectorAll("[data-user-initials]").forEach(function(el){ el.textContent = initials(user); });
      document.querySelectorAll("[data-user-firstname]").forEach(function(el){ el.textContent = user.firstName || "Account"; });
      document.querySelectorAll("[data-dashboard-link]").forEach(function(el){
        el.setAttribute("href", DASHBOARD_BY_ROLE[user.role] || "student-dashboard.html");
      });
    }
  }

  function wireAuthState(){
    const api = window.PrepWiseAPI;
    if(!api) return;

    applyAuthState();

    // Keep the user's name/role fresh (in case it changed since last login) without blocking render
    if(api.isLoggedIn()){
      api.Auth.me().then(function(r){
        if(r.ok) applyAuthState();
        else if(r.status === 401) { api.clearSession(); applyAuthState(); }
      });
    }

    document.addEventListener("click", function(e){
      const trigger = e.target.closest(".user-menu-trigger");
      if(trigger){
        trigger.closest(".user-menu").classList.toggle("open");
        return;
      }
      if(!e.target.closest(".user-menu-panel")){
        document.querySelectorAll(".user-menu.open").forEach(function(m){ m.classList.remove("open"); });
      }
    });

    document.addEventListener("click", async function(e){
      if(e.target.closest("[data-logout]")){
        e.preventDefault();
        await api.Auth.logout();
        applyAuthState();
        window.location.href = "index.html";
      }
    });
  }

  /** Redirects anonymous visitors away from a page that requires login (dashboards). Returns true if allowed to proceed. */
  function requireAuthOrRedirect(allowedRoles){
    const api = window.PrepWiseAPI;
    if(!api || !api.isLoggedIn()){
      window.location.href = "login.html?redirect=" + encodeURIComponent(location.pathname.split("/").pop());
      return false;
    }
    const user = api.getUser();
    if(allowedRoles && user && !allowedRoles.includes(user.role)){
      window.location.href = (DASHBOARD_BY_ROLE[user.role] || "index.html");
      return false;
    }
    return true;
  }

  /* ---------- Accordion ---------- */
  function initAccordions(){
    document.addEventListener("click", function(e){
      const head = e.target.closest(".accordion-head");
      if(!head) return;
      const item = head.closest(".accordion-item");
      const body = item.querySelector(".accordion-body");
      const wasOpen = item.classList.contains("open");
      // close siblings in the same group
      const group = item.closest("[data-accordion-group]");
      if(group){
        group.querySelectorAll(".accordion-item.open").forEach(function(si){
          if(si !== item){ si.classList.remove("open"); si.querySelector(".accordion-body").style.maxHeight = null; }
        });
      }
      item.classList.toggle("open", !wasOpen);
      body.style.maxHeight = !wasOpen ? body.scrollHeight + "px" : null;
    });
  }

  /* ---------- Tabs ---------- */
  function initTabs(){
    document.addEventListener("click", function(e){
      const btn = e.target.closest(".tab-btn");
      if(!btn) return;
      const group = btn.closest("[data-tabs]");
      const target = btn.getAttribute("data-tab-target");
      group.querySelectorAll(".tab-btn").forEach(function(b){ b.classList.remove("active"); });
      group.querySelectorAll(".tab-panel").forEach(function(p){ p.classList.remove("active"); });
      btn.classList.add("active");
      const panel = group.querySelector('[data-tab-panel="' + target + '"]');
      if(panel) panel.classList.add("active");
    });
  }

  /* ---------- Pricing monthly/annual toggle ---------- */
  function initPricingToggle(){
    document.querySelectorAll(".plan-toggle").forEach(function(toggle){
      toggle.addEventListener("click", function(e){
        const btn = e.target.closest("button");
        if(!btn) return;
        const mode = btn.getAttribute("data-mode");
        toggle.querySelectorAll("button").forEach(function(b){ b.classList.remove("active"); });
        btn.classList.add("active");
        document.querySelectorAll(".price-card .price").forEach(function(priceEl){
          const val = priceEl.getAttribute("data-" + mode);
          const suffix = priceEl.querySelector("span");
          if(val !== null){
            priceEl.childNodes[0].nodeValue = val + " ";
            if(suffix) suffix.textContent = mode === "annual" ? "/year" : "/month";
          }
        });
      });
    });
  }

  /* ---------- Readiness Ring ---------- */
  function initRings(){
    document.querySelectorAll(".ring-progress").forEach(function(circle){
      const pct = parseFloat(circle.getAttribute("data-percent") || "0");
      const r = circle.r.baseVal.value;
      const c = 2 * Math.PI * r;
      circle.style.strokeDasharray = c;
      circle.style.strokeDashoffset = c;
      const animate = function(){
        circle.style.strokeDashoffset = c - (pct/100) * c;
      };
      if("IntersectionObserver" in window){
        const io = new IntersectionObserver(function(entries){
          entries.forEach(function(en){ if(en.isIntersecting){ animate(); io.disconnect(); } });
        }, {threshold:.4});
        io.observe(circle);
      } else { animate(); }
    });
  }

  /* ---------- Countdown ---------- */
  function initCountdowns(){
    document.querySelectorAll("[data-countdown]").forEach(function(el){
      const target = new Date(el.getAttribute("data-countdown") + "T00:00:00");
      function tick(){
        const now = new Date();
        let diff = Math.max(0, target - now);
        const days = Math.floor(diff / 86400000);
        el.textContent = days;
      }
      tick();
      setInterval(tick, 3600000);
    });
  }

  /* ---------- Animated counters ---------- */
  function initCounters(){
    document.querySelectorAll("[data-count-to]").forEach(function(el){
      const to = parseFloat(el.getAttribute("data-count-to"));
      const dur = 1400;
      const run = function(){
        const start = performance.now();
        function frame(now){
          const p = Math.min(1, (now - start)/dur);
          const eased = 1 - Math.pow(1-p, 3);
          el.textContent = Math.round(to * eased).toLocaleString();
          if(p < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      };
      if("IntersectionObserver" in window){
        const io = new IntersectionObserver(function(entries){
          entries.forEach(function(en){ if(en.isIntersecting){ run(); io.disconnect(); } });
        }, {threshold:.4});
        io.observe(el);
      } else { run(); }
    });
  }

  /* ---------- Back to top ---------- */
  function initBackToTop(){
    const btn = document.querySelector(".back-to-top");
    if(!btn) return;
    window.addEventListener("scroll", function(){
      btn.classList.toggle("show", window.scrollY > 600);
    });
    btn.addEventListener("click", function(){ window.scrollTo({top:0, behavior:"smooth"}); });
  }

  /* ---------- Mock form handling (forms NOT wired to a real endpoint) ---------- */
  function initForms(){
    document.querySelectorAll("form[data-demo-form]").forEach(function(form){
      if(form.hasAttribute("data-api-form")) return; // handled by a dedicated init*Form() below
      form.addEventListener("submit", function(e){
        e.preventDefault();
        const success = form.querySelector(".form-success");
        const btn = form.querySelector('[type="submit"]');
        if(btn){ btn.disabled = true; const orig = btn.textContent; btn.textContent = "Please wait..."; setTimeout(function(){ btn.disabled = false; btn.textContent = orig; if(success) success.classList.add("show"); form.reset(); }, 700); }
        else if(success){ success.classList.add("show"); form.reset(); }
      });
    });
  }

  /* ---------- Client-side demo search ---------- */
  const SEARCH_INDEX = [
    {t:"AI Study Assistant", u:"ai-study-assistant.html", c:"AI Tools"},
    {t:"AI Homework Helper", u:"homework-helper.html", c:"AI Tools"},
    {t:"CBT Exam Engine", u:"cbt-exam-engine.html", c:"Exams"},
    {t:"Question Bank", u:"question-bank.html", c:"Exams"},
    {t:"Past Questions", u:"past-questions.html", c:"Exams"},
    {t:"AI Exam Predictor", u:"exam-predictor.html", c:"AI Tools"},
    {t:"Study Planner", u:"study-planner.html", c:"Tools"},
    {t:"Digital Library", u:"digital-library.html", c:"Resources"},
    {t:"Video Learning", u:"video-learning.html", c:"Resources"},
    {t:"AI Notes & Flashcards", u:"notes.html", c:"Resources"},
    {t:"Gamification & Rewards", u:"gamification.html", c:"Tools"},
    {t:"Pricing Plans", u:"pricing.html", c:"Account"},
    {t:"Blog: WAEC Tips", u:"blog.html", c:"Blog"},
    {t:"Community & Study Groups", u:"community.html", c:"Community"},
    {t:"Student Dashboard", u:"student-dashboard.html", c:"Dashboards"},
    {t:"Parent Dashboard", u:"parent-dashboard.html", c:"Dashboards"},
    {t:"Teacher Dashboard", u:"teacher-dashboard.html", c:"Dashboards"},
    {t:"School Dashboard", u:"school-dashboard.html", c:"Dashboards"},
    {t:"WAEC Preparation", u:"cbt-exam-engine.html", c:"Exams"},
    {t:"JAMB UTME Practice", u:"cbt-exam-engine.html", c:"Exams"},
    {t:"Mathematics", u:"question-bank.html", c:"Subjects"},
    {t:"English Language", u:"question-bank.html", c:"Subjects"},
    {t:"Contact PrepWise", u:"contact.html", c:"Support"},
    {t:"FAQ", u:"faq.html", c:"Support"},
    {t:"About PrepWise", u:"about.html", c:"Company"}
  ];
  function initSearch(){
    const openers = document.querySelectorAll("[data-search-open]");
    const modal = document.getElementById("search-modal");
    if(!modal) return;
    const input = modal.querySelector("input");
    const results = modal.querySelector(".search-results");
    function open(){ modal.classList.add("open"); document.body.style.overflow="hidden"; setTimeout(function(){ input.focus(); },50); render(""); }
    function close(){ modal.classList.remove("open"); document.body.style.overflow=""; }
    function render(q){
      const list = q.trim() === "" ? SEARCH_INDEX.slice(0,8) : SEARCH_INDEX.filter(function(i){ return i.t.toLowerCase().includes(q.toLowerCase()) || i.c.toLowerCase().includes(q.toLowerCase()); });
      results.innerHTML = list.length ? list.map(function(i){
        return '<a href="'+i.u+'" class="search-result"><span>'+i.t+'</span><span class="badge outline">'+i.c+'</span></a>';
      }).join("") : '<p class="text-muted" style="padding:1rem;">No results. Try “WAEC”, “JAMB”, or “dashboard”.</p>';
    }
    openers.forEach(function(o){ o.addEventListener("click", function(e){ e.preventDefault(); open(); }); });
    modal.addEventListener("click", function(e){ if(e.target === modal) close(); });
    modal.querySelectorAll("[data-search-close]").forEach(function(b){ b.addEventListener("click", close); });
    input && input.addEventListener("input", function(){ render(input.value); });
    document.addEventListener("keydown", function(e){
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"){ e.preventDefault(); open(); }
      if(e.key === "Escape") close();
    });
  }

  /* ---------- AI Chat demo widget ---------- */
  const AI_RESPONSES = [
    {k:["quadratic"], a:"To solve a quadratic ax²+bx+c=0, use x = (-b ± √(b²-4ac)) / 2a. Want me to work through a WAEC-style example step by step?"},
    {k:["photosynthesis"], a:"Photosynthesis: 6CO₂ + 6H₂O + light energy → C₆H₁₂O₆ + 6O₂. It happens in the chloroplast, mainly using chlorophyll to trap light energy. Want a diagram or a 5-question quiz on this topic?"},
    {k:["jamb", "utme"], a:"For JAMB UTME, I'd recommend: 1) Take a diagnostic CBT mock today, 2) Focus revision on your two weakest subjects this week, 3) Do 20 timed questions daily. Want me to generate a personalised 4-week JAMB study plan?"},
    {k:["waec"], a:"For WAEC, theory + objective practice both matter. I can generate past questions by subject and year, mark your essay answers, or build a revision timetable — what would help most right now?"},
    {k:["essay", "grammar"], a:"Paste your essay or a paragraph and I'll check grammar, structure, and give WAEC-style scoring feedback with suggestions for improvement."},
    {k:["flashcard"], a:"I can turn any topic or uploaded note into flashcards instantly. Try: “Make flashcards on the Nigerian Civil War” or upload a PDF and I'll extract the key terms."},
    {k:["hello","hi","hey"], a:"Hi! I'm the PrepWise AI Study Assistant. Ask me to explain a concept, solve a problem, generate practice questions, or build you a study plan."}
  ];
  function aiReply(msg){
    const lower = msg.toLowerCase();
    for(const r of AI_RESPONSES){ if(r.k.some(function(k){ return lower.includes(k); })) return r.a; }
    return "Good question! In the full PrepWise app I'd pull this from our curriculum-aligned knowledge base and your study history. For this preview, try asking about “quadratic equations”, “photosynthesis”, “JAMB”, “WAEC”, “essay”, or “flashcards”.";
  }
  function initAIChat(){
    const bubble = document.querySelector(".ai-chat-bubble button");
    const panel = document.getElementById("ai-chat-panel");
    if(!bubble || !panel) return;
    const body = panel.querySelector(".ai-chat-body");
    const form = panel.querySelector("form");
    const input = panel.querySelector("input");
    const history = [];

    function addMsg(text, who){
      const div = document.createElement("div");
      div.className = "ai-msg " + who;
      div.textContent = text;
      body.appendChild(div);
      body.scrollTop = body.scrollHeight;
      return div;
    }
    function addTyping(){
      const div = addMsg("···", "ai");
      div.classList.add("ai-typing");
      return div;
    }

    bubble.addEventListener("click", function(){ panel.classList.toggle("open"); if(panel.classList.contains("open")) input.focus(); });
    panel.querySelectorAll("[data-chat-close]").forEach(function(b){ b.addEventListener("click", function(){ panel.classList.remove("open"); }); });

    if(form){
      form.addEventListener("submit", async function(e){
        e.preventDefault();
        const val = input.value.trim();
        if(!val) return;
        addMsg(val, "user");
        input.value = "";

        const api = window.PrepWiseAPI;
        const typingEl = addTyping();

        if(api && api.isLoggedIn()){
          const r = await api.AI.chat(val, history);
          typingEl.remove();
          if(r.ok){
            history.push({ role: "user", content: val });
            history.push({ role: "assistant", content: r.data.data.reply });
            addMsg(r.data.data.reply, "ai");
          } else {
            addMsg(aiReply(val), "ai");
          }
        } else {
          setTimeout(function(){
            typingEl.remove();
            addMsg(aiReply(val), "ai");
            if(body.querySelectorAll(".ai-msg.ai").length === 2){
              const nudge = addMsg("Tip: log in for real AI answers grounded in the PrepWise question bank — this preview uses canned responses.", "ai");
              nudge.style.opacity = ".8";
              nudge.style.fontStyle = "italic";
            }
          }, 450);
        }
      });
    }
  }

  /* ---------- Auth forms: login & register (real API) ---------- */
  function fieldError(form, message){
    let err = form.querySelector(".form-error");
    if(!err){
      err = document.createElement("p");
      err.className = "form-error";
      form.appendChild(err);
    }
    err.textContent = message;
    err.classList.add("show");
  }
  function clearFieldError(form){
    const err = form.querySelector(".form-error");
    if(err) err.classList.remove("show");
  }

  function initAuthForms(){
    const api = window.PrepWiseAPI;
    if(!api) return;

    const loginForm = document.querySelector('form[data-api-form="login"]');
    if(loginForm){
      loginForm.addEventListener("submit", async function(e){
        e.preventDefault();
        clearFieldError(loginForm);
        const btn = loginForm.querySelector('[type="submit"]');
        const orig = btn.textContent;
        btn.disabled = true; btn.textContent = "Logging in...";

        const email = loginForm.querySelector("#lEmail").value.trim();
        const password = loginForm.querySelector("#lPass").value;
        const r = await api.Auth.login({ email, password });

        btn.disabled = false; btn.textContent = orig;

        if(r.ok){
          loginForm.querySelector(".form-success")?.classList.add("show");
          const params = new URLSearchParams(location.search);
          const redirect = params.get("redirect");
          setTimeout(function(){
            window.location.href = redirect || (DASHBOARD_BY_ROLE[r.data.data.user.role] || "student-dashboard.html");
          }, 500);
        } else if(r.data?.requiresTwoFactor){
          fieldError(loginForm, "This account has 2FA enabled — 2FA code entry isn't part of this demo UI yet. Use the API directly with a totpCode field.");
        } else {
          fieldError(loginForm, r.data?.message || "Login failed. Check your email and password and try again.");
        }
      });
    }

    const registerForm = document.querySelector('form[data-api-form="register"]');
    if(registerForm){
      registerForm.addEventListener("submit", async function(e){
        e.preventDefault();
        clearFieldError(registerForm);
        const btn = registerForm.querySelector('[type="submit"]');
        const orig = btn.textContent;
        btn.disabled = true; btn.textContent = "Creating account...";

        const payload = {
          firstName: registerForm.querySelector("#rFirst").value.trim(),
          lastName: registerForm.querySelector("#rLast").value.trim(),
          email: registerForm.querySelector("#rEmail").value.trim(),
          phone: registerForm.querySelector("#rPhone").value.trim() || undefined,
          password: registerForm.querySelector("#rPass").value,
          role: { Student: "STUDENT", Parent: "PARENT", Teacher: "TEACHER", "School Administrator": "SCHOOL_ADMIN" }[registerForm.querySelector("#rRole").value] || "STUDENT"
        };
        const r = await api.Auth.register(payload);

        btn.disabled = false; btn.textContent = orig;

        if(r.ok){
          registerForm.querySelector(".form-success")?.classList.add("show");
          setTimeout(function(){
            window.location.href = DASHBOARD_BY_ROLE[r.data.data.user.role] || "student-dashboard.html";
          }, 700);
        } else {
          const detail = r.data?.details?.[0]?.message;
          fieldError(registerForm, detail || r.data?.message || "Registration failed. Please check your details and try again.");
        }
      });
    }
  }

  /* ---------- Contact form (public API endpoint, no login required) ---------- */
  function initContactForm(){
    const api = window.PrepWiseAPI;
    const form = document.querySelector('form[data-api-form="contact"]');
    if(!form || !api) return;

    form.addEventListener("submit", async function(e){
      e.preventDefault();
      clearFieldError(form);
      const btn = form.querySelector('[type="submit"]');
      const orig = btn.textContent;
      btn.disabled = true; btn.textContent = "Sending...";

      const payload = {
        name: form.querySelector("#cName").value.trim(),
        email: form.querySelector("#cEmail").value.trim(),
        subject: form.querySelector("#cSubject").value,
        message: form.querySelector("#cMsg").value.trim()
      };
      const r = await api.Support.createPublic(payload);

      btn.disabled = false; btn.textContent = orig;

      if(r.ok){
        form.querySelector(".form-success").textContent = r.data.message || "Thanks! We'll get back to you within one business day.";
        form.querySelector(".form-success").classList.add("show");
        form.reset();
      } else {
        fieldError(form, r.data?.message || "Something went wrong sending your message — please try WhatsApp or email instead.");
      }
    });
  }

  /* ---------- Pricing checkout (real API when logged in) ---------- */
  function initPricingCheckout(){
    const api = window.PrepWiseAPI;
    document.querySelectorAll("[data-checkout-plan]").forEach(function(btn){
      btn.addEventListener("click", async function(e){
        if(!api || !api.isLoggedIn()){
          return; // let the link's normal href (register.html) proceed
        }
        e.preventDefault();
        const planTier = btn.getAttribute("data-checkout-plan");
        const provider = btn.getAttribute("data-checkout-provider") || "PAYSTACK";
        const cycleToggle = document.querySelector(".plan-toggle button.active");
        const billingCycle = cycleToggle && cycleToggle.getAttribute("data-mode") === "annual" ? "ANNUAL" : "MONTHLY";

        const orig = btn.textContent;
        btn.textContent = "Redirecting..."; btn.setAttribute("disabled", "true");

        const r = await api.Billing.checkout({ planTier, billingCycle, provider });

        btn.textContent = orig; btn.removeAttribute("disabled");

        if(r.ok){
          const url = r.data.data.checkout?.authorization_url || r.data.data.checkout?.link || r.data.data.checkout?.url;
          if(url){ window.location.href = url; }
          else { window.location.href = "pricing.html?payment=simulated&ref=" + r.data.data.payment.reference; }
        } else {
          alert(r.data?.message || "Couldn't start checkout. Please try again or contact support.");
        }
      });
    });
  }

  /* ---------- Gamification page: real leaderboard + personal stats ---------- */
  function initGamificationPage(){
    const api = window.PrepWiseAPI;
    const table = document.querySelector("[data-leaderboard-body]");
    if(!table || !api) return;

    api.Gamification.leaderboard({ limit: 10 }).then(function(r){
      if(!r.ok || !r.data.data.length) return;
      table.innerHTML = r.data.data.map(function(row){
        const medal = row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : row.rank === 3 ? "🥉" : row.rank;
        const name = row.user ? (row.user.firstName + " " + row.user.lastName) : "Student";
        return "<tr><td>" + medal + "</td><td>" + name + "</td><td>" + row.xp.toLocaleString() + "</td><td>" + row.currentStreak + " days</td></tr>";
      }).join("");
    });

    if(api.isLoggedIn()){
      const statNodes = document.querySelectorAll("[data-my-stat]");
      if(statNodes.length){
        api.Gamification.me().then(function(r){
          if(!r.ok) return;
          const d = r.data.data;
          document.querySelectorAll('[data-my-stat="streak"]').forEach(function(el){ el.textContent = "🔥 " + d.currentStreak; });
          document.querySelectorAll('[data-my-stat="level"]').forEach(function(el){ el.textContent = "Lv. " + d.level; });
          document.querySelectorAll('[data-my-stat="xp"]').forEach(function(el){ el.textContent = d.xp.toLocaleString(); });
          document.querySelectorAll('[data-my-stat="badges"]').forEach(function(el){ el.textContent = (d.badges || []).length; });
        });
      }
    }
  }

  /* ---------- Blog listing: progressive enhancement over the static cards ---------- */
  function initBlogPage(){
    const api = window.PrepWiseAPI;
    const grid = document.querySelector("[data-blog-grid]");
    if(!grid || !api) return;

    api.Blog.list({ pageSize: 9 }).then(function(r){
      if(!r.ok || !r.data.data.length) return; // keep the static fallback cards already in the HTML
      grid.innerHTML = r.data.data.map(function(post){
        return '<a href="blog-post.html?slug=' + encodeURIComponent(post.slug) + '" class="card">' +
          '<span class="badge blue">' + (post.category || "PrepWise") + '</span>' +
          '<h4 style="margin-top:.8rem;">' + post.title + '</h4>' +
          '<p class="text-muted" style="font-size:.85rem;">' + (post.excerpt || "") + '</p></a>';
      }).join("");
    });
  }

  /* ---------- CBT live exams (real backend, for logged-in users) — separate from the anonymous local demo ---------- */
  function initLiveExams(){
    const api = window.PrepWiseAPI;
    const section = document.querySelector("[data-live-exams]");
    if(!section || !api) return;

    const guestNote = section.querySelector("[data-live-exams-guest]");
    const listEl = section.querySelector("[data-live-exams-list]");
    const runner = section.querySelector("[data-live-exam-runner]");

    if(!api.isLoggedIn()){
      if(guestNote) guestNote.style.display = "";
      return;
    }
    if(guestNote) guestNote.style.display = "none";

    api.Exams.list({}).then(function(r){
      if(!r.ok || !listEl) return;
      if(!r.data.data.length){
        listEl.innerHTML = '<p class="text-muted">No live exams published yet — check back soon, or ask your teacher/admin to create one.</p>';
        return;
      }
      listEl.innerHTML = r.data.data.map(function(exam){
        return '<div class="card flex justify-between items-center" style="flex-wrap:wrap;gap:1rem;margin-bottom:1rem;">' +
          '<div><strong>' + exam.title + '</strong><p class="text-muted mb-0" style="font-size:.85rem;">' + exam.examBody + (exam.subject ? " · " + exam.subject.name : "") + ' · ' + exam._count.examQuestions + ' questions · ' + exam.durationMins + ' min</p></div>' +
          '<button class="btn btn-primary btn-sm" data-start-exam="' + exam.id + '">Start Exam</button></div>';
      }).join("");

      listEl.querySelectorAll("[data-start-exam]").forEach(function(btn){
        btn.addEventListener("click", function(){ runLiveExam(btn.getAttribute("data-start-exam")); });
      });
    });

    async function runLiveExam(examId){
      const r = await api.Exams.start(examId);
      if(!r.ok){ alert(r.data?.message || "Could not start this exam."); return; }

      const { attemptId, questions } = r.data.data;
      let idx = 0;

      listEl.style.display = "none";
      runner.style.display = "block";
      runner.innerHTML = "";

      function renderQuestion(){
        const q = questions[idx];
        runner.innerHTML =
          '<p class="text-muted" style="font-size:.85rem;">Question ' + (idx + 1) + ' of ' + questions.length + '</p>' +
          '<h4>' + q.prompt + '</h4>' +
          '<div class="live-exam-opts"></div>';
        const optsEl = runner.querySelector(".live-exam-opts");
        (q.options || []).forEach(function(opt){
          const b = document.createElement("button");
          b.className = "btn btn-outline btn-block";
          b.style.textAlign = "left";
          b.style.marginBottom = ".7rem";
          b.textContent = opt.key + ".  " + opt.text;
          b.addEventListener("click", async function(){
            await api.Exams.answer(attemptId, { questionId: q.id, selectedAnswer: opt.key });
            idx++;
            if(idx < questions.length) renderQuestion();
            else finishExam();
          });
          optsEl.appendChild(b);
        });
      }

      async function finishExam(){
        runner.innerHTML = '<p class="text-muted">Grading your exam...</p>';
        const r2 = await api.Exams.submit(attemptId);
        if(!r2.ok){ runner.innerHTML = '<p class="form-error show">Could not submit the exam. Your answers were saved — try again from My Dashboard.</p>'; return; }
        const { attempt, gamification } = r2.data.data;
        runner.innerHTML =
          '<div class="center"><h3>Score: ' + attempt.score + ' / ' + attempt.totalMarks + ' (' + attempt.percentage + '%)</h3>' +
          '<p>+' + gamification.xpGained + ' XP' + (gamification.leveledUp ? ' — Level up! 🎉' : '') + '</p>' +
          '<a href="' + DASHBOARD_BY_ROLE[api.getUser().role] + '" class="btn btn-primary">View in My Dashboard</a></div>';
      }

      renderQuestion();
    }
  }

  /* ---------- Teacher dashboard AI tools (real API) ---------- */
  function initTeacherAITools(){
    const api = window.PrepWiseAPI;
    const lessonForm = document.querySelector("[data-ai-lesson-form]");
    const questionForm = document.querySelector("[data-ai-question-form]");
    if((!lessonForm && !questionForm) || !api) return;

    if(lessonForm){
      lessonForm.addEventListener("submit", async function(e){
        e.preventDefault();
        const out = lessonForm.querySelector(".form-success");
        const btn = lessonForm.querySelector('[type="submit"]');
        const topic = lessonForm.querySelector("#lessonTopic").value.trim();
        btn.disabled = true; btn.textContent = "Generating...";
        const r = await api.AI.chat("Create a full lesson plan (objectives, materials, step-by-step delivery, assessment) for the topic: " + topic);
        btn.disabled = false; btn.textContent = "Generate Lesson Plan";
        out.textContent = r.ok ? r.data.data.reply : (r.data?.message || "Could not generate a lesson plan — please try again.");
        out.classList.add("show");
      });
    }

    if(questionForm){
      const subjectSelect = questionForm.querySelector("#qSubject");
      api.Subjects.list().then(function(r){
        if(r.ok && r.data.data.length){
          subjectSelect.innerHTML = r.data.data.map(function(s){ return '<option value="' + s.id + '">' + s.name + "</option>"; }).join("");
        } else {
          subjectSelect.innerHTML = '<option value="">No subjects found — seed the database first</option>';
        }
      });

      questionForm.addEventListener("submit", async function(e){
        e.preventDefault();
        const out = questionForm.querySelector(".form-success");
        const btn = questionForm.querySelector('[type="submit"]');
        btn.disabled = true; btn.textContent = "Generating...";

        const r = await api.Questions.aiGenerate({
          topic: questionForm.querySelector("#qTopic").value.trim(),
          subjectId: subjectSelect.value,
          difficulty: questionForm.querySelector("#qDifficulty").value,
          count: parseInt(questionForm.querySelector("#qCount").value, 10) || 10
        });

        btn.disabled = false; btn.textContent = "Generate Questions";
        if(r.ok){
          out.textContent = r.data.data.length + " questions generated and saved to the question bank.";
          out.classList.add("show");
        } else {
          out.textContent = r.data?.message || "Could not generate questions — please try again.";
          out.classList.add("show");
        }
      });
    }
  }

  /* ---------- Dashboards: auth guard + real data loading ---------- */
  function setText(root, selector, value){
    const el = root.querySelector(selector);
    if(el) el.textContent = value;
  }

  async function initStudentDashboard(){
    const root = document.querySelector('[data-dashboard-page="student"]');
    if(!root) return;
    if(!requireAuthOrRedirect(["STUDENT", "ADMIN"])) return;
    const api = window.PrepWiseAPI;
    const user = api.getUser();
    setText(root, "[data-dash-name]", user?.firstName || "there");

    const [gami, attempts] = await Promise.all([api.Gamification.me(), api.Exams.myAttempts()]);
    if(gami.ok){
      setText(root, '[data-dash-stat="xp"]', gami.data.data.xp.toLocaleString());
      setText(root, '[data-dash-stat="level"]', "Level " + gami.data.data.level);
      setText(root, '[data-dash-stat="streak"]', gami.data.data.currentStreak + "-day streak");
    }
    if(attempts.ok){
      const tbody = root.querySelector("[data-recent-activity]");
      if(tbody && attempts.data.data.length){
        tbody.innerHTML = attempts.data.data.slice(0, 6).map(function(a){
          return "<tr><td>CBT Mock Exam</td><td>" + (a.exam.subject?.name || a.exam.examBody) + "</td><td>" + a.score + "/" + a.totalMarks + "</td><td>" + new Date(a.createdAt).toLocaleDateString() + "</td></tr>";
        }).join("");
      }
    }
  }

  async function initParentDashboard(){
    const root = document.querySelector('[data-dashboard-page="parent"]');
    if(!root) return;
    if(!requireAuthOrRedirect(["PARENT", "ADMIN"])) return;
    const api = window.PrepWiseAPI;

    const childrenRes = await api.Parents.children();
    const select = root.querySelector("[data-child-select]");
    if(!childrenRes.ok || !childrenRes.data.data.length){
      root.querySelector("[data-parent-empty]")?.removeAttribute("hidden");
      return;
    }
    const children = childrenRes.data.data;
    if(select){
      select.innerHTML = children.map(function(c){ return '<option value="' + c.id + '">' + c.firstName + " " + c.lastName + "</option>"; }).join("");
      select.addEventListener("change", function(){ loadChild(select.value); });
    }
    async function loadChild(studentId){
      const r = await api.Parents.childOverview(studentId);
      if(!r.ok) return;
      const d = r.data.data;
      setText(root, '[data-dash-stat="minutes"]', d.studyMinutesThisWeek + " min");
      const weak = root.querySelector("[data-weak-areas]");
      if(weak && d.weakestSubjects.length){
        weak.innerHTML = d.weakestSubjects.map(function(w){ return "<li style='padding:.5rem 0;border-bottom:1px solid var(--border);'>⚠️ " + w.subject + " (" + w.average + "% mastery)</li>"; }).join("");
      }
    }
    loadChild(children[0].id);
  }

  async function initTeacherDashboard(){
    const root = document.querySelector('[data-dashboard-page="teacher"]');
    if(!root) return;
    if(!requireAuthOrRedirect(["TEACHER", "ADMIN"])) return;
    const api = window.PrepWiseAPI;

    const [students, analytics] = await Promise.all([api.Teachers.myStudents(), api.Teachers.myAnalytics()]);
    if(students.ok) setText(root, "[data-student-count]", students.data.data.length);
    if(analytics.ok && analytics.data.data.length){
      const avg = Math.round(analytics.data.data.reduce(function(s, e){ return s + (e.averagePercentage || 0); }, 0) / analytics.data.data.length);
      setText(root, "[data-class-average]", avg + "%");
    }
  }

  async function initSchoolDashboard(){
    const root = document.querySelector('[data-dashboard-page="school"]');
    if(!root) return;
    if(!requireAuthOrRedirect(["SCHOOL_ADMIN", "ADMIN"])) return;
    const api = window.PrepWiseAPI;
    const user = api.getUser();
    if(!user?.schoolId){
      root.querySelector("[data-school-empty]")?.removeAttribute("hidden");
      return;
    }
    const r = await api.Schools.dashboard(user.schoolId);
    if(!r.ok) return;
    const d = r.data.data;
    setText(root, "[data-school-stat=\"students\"]", d.studentCount.toLocaleString());
    setText(root, "[data-school-stat=\"teachers\"]", d.teacherCount.toLocaleString());
    setText(root, "[data-school-stat=\"avgscore\"]", d.avgScore != null ? d.avgScore + "%" : "—");
    setText(root, "[data-school-stat=\"cbtruns\"]", d.cbtRunsThisPeriod.toLocaleString());
  }

  /* ---------- CBT demo engine (used on cbt-exam-engine.html) ---------- */
  function initCBTDemo(){
    const quiz = document.getElementById("cbt-demo");
    if(!quiz) return;
    const questions = JSON.parse(quiz.getAttribute("data-questions"));
    let idx = 0, score = 0, timeLeft = 60, timerId;
    const qText = quiz.querySelector(".cbt-question");
    const opts = quiz.querySelector(".cbt-options");
    const progressEl = quiz.querySelector(".cbt-progress span");
    const counter = quiz.querySelector(".cbt-counter");
    const timerEl = quiz.querySelector(".cbt-timer");
    const resultEl = quiz.querySelector(".cbt-result");
    const startBtn = quiz.querySelector(".cbt-start");
    const stage = quiz.querySelector(".cbt-stage");

    function renderQ(){
      clearInterval(timerId);
      timeLeft = 60;
      timerEl.textContent = timeLeft + "s";
      timerId = setInterval(function(){
        timeLeft--; timerEl.textContent = timeLeft + "s";
        if(timeLeft <= 0){ clearInterval(timerId); next(null); }
      }, 1000);
      const q = questions[idx];
      qText.textContent = q.q;
      counter.textContent = "Question " + (idx+1) + " of " + questions.length;
      progressEl.style.width = ((idx)/questions.length*100) + "%";
      opts.innerHTML = "";
      q.options.forEach(function(opt, i){
        const b = document.createElement("button");
        b.className = "btn btn-outline btn-block cbt-opt";
        b.style.textAlign = "left";
        b.style.marginBottom = ".7rem";
        b.textContent = String.fromCharCode(65+i) + ".  " + opt;
        b.addEventListener("click", function(){ next(i); });
        opts.appendChild(b);
      });
    }
    function next(choice){
      clearInterval(timerId);
      if(choice === questions[idx].correct) score++;
      idx++;
      if(idx < questions.length) renderQ();
      else finish();
    }
    function finish(){
      progressEl.style.width = "100%";
      stage.style.display = "none";
      resultEl.style.display = "block";
      const pct = Math.round((score/questions.length)*100);
      resultEl.querySelector(".cbt-score").textContent = score + " / " + questions.length + " (" + pct + "%)";
      resultEl.querySelector(".cbt-msg").textContent = pct >= 70 ? "Excellent! You're exam-ready on this topic." : pct >= 40 ? "Good start — review the flagged topics and try again." : "Let's build this up together — check the AI Study Assistant for a revision plan.";
    }
    startBtn.addEventListener("click", function(){
      idx = 0; score = 0;
      startBtn.parentElement.style.display = "none";
      stage.style.display = "block";
      resultEl.style.display = "none";
      renderQ();
    });
    quiz.querySelectorAll(".cbt-retry").forEach(function(b){ b.addEventListener("click", function(){
      resultEl.style.display = "none";
      startBtn.parentElement.style.display = "block";
      stage.style.display = "none";
    }); });
  }

  /* ---------- Init on DOM ready ---------- */
  document.addEventListener("DOMContentLoaded", function(){
    initTheme();
    initFontSize();
    loadPartials().then(function(){
      wireNav();
      wireAuthState();
      initSearch();
      initAIChat();
      // These depend on the header/footer (and, for dashboards, on auth state) being present first
      initStudentDashboard();
      initParentDashboard();
      initTeacherDashboard();
      initSchoolDashboard();
      initLiveExams();
    });
    initAccordions();
    initTabs();
    initPricingToggle();
    initRings();
    initCountdowns();
    initCounters();
    initBackToTop();
    initForms();
    initAuthForms();
    initContactForm();
    initPricingCheckout();
    initGamificationPage();
    initBlogPage();
    initTeacherAITools();
    initCBTDemo();
  });
})();
