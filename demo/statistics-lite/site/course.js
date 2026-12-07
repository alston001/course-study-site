// Course settings, read by assets/app.js, assets/chat.js and tools/*.
// Keep the object valid JSON (double quotes, no trailing commas): the Python tools parse it.
window.COURSE_CONFIG = {
  "id": "stats-ch1",
  "title": "Intro Stats",
  "lang": "en",
  "moduleWord": "Chapter",
  "moduleLabel": "Ch",
  "modules": [
    {
      "id": "ch1",
      "title": "Sampling and Data",
      "desc": "Key terms, kinds of data, sampling methods, frequency tables and experimental design."
    }
  ],
  "chat": false,
  "sources": {
    "dir": "..",
    "rules": [
      {
        "match": "ch0?1",
        "pages": [
          "ch1"
        ]
      }
    ]
  },
  "style": {
    "noDash": true
  },
  "mode": "lite",
  "aiNotice": "This demo was written by AI from the OpenStax Statistics textbook (CC BY 4.0). It may contain mistakes; check against the cited sections."
};
