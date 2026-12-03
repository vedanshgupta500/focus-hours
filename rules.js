globalThis.FocusHours = (() => {
  const defaults = Object.freeze({ start: "09:00", end: "21:00", topics: "", requireTopic: false, override: null });
  const clockPattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const normalize = (value) => String(value ?? "").normalize("NFKC").toLowerCase()
    .replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}+#.]+/gu, " ").trim();
  const escapeRegex = (value) => value.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");

  function settings(value = {}) {
    const { start, end, topics, requireTopic, override } = { ...defaults, ...value };
    return {
      start: clockPattern.test(start) && start !== end ? start : defaults.start,
      end: clockPattern.test(end) && start !== end ? end : defaults.end,
      topics: typeof topics === "string" ? topics.slice(0, 1500) : "",
      requireTopic: requireTopic === true && hasTopics(topics),
      override: ["focus", "pause"].includes(override?.mode) && Number.isFinite(override.until)
        ? override : null
    };
  }

  function boundary(time, now, dayOffset = 0) {
    const date = new Date(now);
    date.setDate(date.getDate() + dayOffset);
    date.setHours(Number(time.slice(0, 2)), Number(time.slice(3)), 0, 0);
    return date;
  }

  function nextTime(time, now) {
    const today = boundary(time, now);
    return today > now ? today : boundary(time, now, 1);
  }

  function status(value, now = new Date()) {
    const { start, end, override } = settings(value);
    const startToday = boundary(start, now);
    const endToday = boundary(end, now);
    const overnight = minutes(start) > minutes(end);
    const scheduled = overnight ? now >= startToday || now < endToday
      : now >= startToday && now < endToday;
    const activeOverride = override?.until > now.getTime() ? override : null;
    const active = activeOverride ? activeOverride.mode === "focus" : scheduled;
    const session = scheduled
      ? (now >= startToday ? startToday : boundary(start, now, -1)).getTime()
      : activeOverride?.until;
    return {
      active, scheduled, override: activeOverride, session,
      nextStart: nextTime(start, now),
      nextEnd: nextTime(end, now)
    };
  }

  const instructional = /\b(?:tutorials?|courses?|for beginners|fundamentals|step by step|walkthrough|crash course|documentation|lessons?|lectures?|explained|explains|overview|introduction to|getting started|workshop|practice problems?|worked examples?|build along|how to|how does|how do|how is|why does|what is|what are|learn|guide|installation|setup|troubleshooting|debugging|best practices|in depth)\b/u;
  const entertainment = /\b(?:funny|memes?|pranks?|vlogs?|celebrity|gossip|reaction videos?|reacts? to|try not to laugh|music videos?|official video|official trailer|movie trailers?|movie clips?|movie recaps?|gameplay|let s play|lets play|playthrough|speedrun|gaming highlights|sports highlights|match highlights|stream highlights|stand up comedy|asmr|unboxing|viral clips?|fun videos?|rank up|free skins|loot boxes|full movies?|full episodes?|funniest|compilation of)\b/u;
  const stopWords = new Set(("a an the and to in on of for with without by using from into at or is are do does how what why can i me my learn learning create creating build building make making full beginner beginners tutorial tutorials guide course courses step basics basic quick intro introduction setup explained simple complete use").split(" "));

  function words(value) {
    return normalize(value).split(" ").map((word) => word.replace(/^\.+|\.+$/g, ""))
      .filter((word) => word && !stopWords.has(word));
  }

  function topicList(topics) {
    return (typeof topics === "string" ? topics : "").split(/[,\n]/)
      .map(normalize).filter((topic) => topic.length >= 2);
  }

  function hasTopics(topics) {
    return topicList(topics).length > 0;
  }

  function includesTopic(value, topics) {
    return topicList(topics).some((topic) => new RegExp(`(?:^| )${escapeRegex(topic)}(?= |$)`, "u").test(value));
  }

  function allowQuery(query, { topics = "", requireTopic = false } = {}) {
    const value = normalize(query);
    if (!value || value.length > 180 || !words(value).length || entertainment.test(value)) return false;
    return includesTopic(value, topics) || (!requireTopic && instructional.test(value));
  }

  function allowResult(title, query, topics = "") {
    const value = normalize(title);
    const titleWords = new Set(words(title));
    const queryWords = words(query);
    const specificWords = queryWords.filter((word) => word !== "project" && word !== "projects");
    const relevant = (specificWords.length ? specificWords : queryWords).some((word) => titleWords.has(word) ||
      (word.length >= 4 && (titleWords.has(word + "s") ||
        (word.endsWith("s") && titleWords.has(word.slice(0, -1))))));
    return relevant && !entertainment.test(value) &&
      (instructional.test(value) || includesTopic(value, topics));
  }

  return { defaults, clockPattern, settings, status, hasTopics, allowQuery, allowResult };
})();
