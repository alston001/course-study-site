// Course settings, read by assets/app.js, assets/chat.js and tools/*.
// Keep the object valid JSON (double quotes, no trailing commas): the Python tools parse it.
window.COURSE_CONFIG = {
  "id": "oxstats",
  "title": "Statistics",
  "lang": "en",
  "moduleWord": "Chapter",
  "moduleLabel": "Ch",
  "modules": [
    {
      "id": "ch1",
      "title": "Sampling and Data",
      "desc": "What data is, how samples are drawn, and why two samples never agree exactly."
    },
    {
      "id": "ch2",
      "prereq": [
        "ch1"
      ],
      "title": "Descriptive Statistics",
      "desc": "Graphs, center, spread and position: summarising a data set honestly."
    },
    {
      "id": "ch3",
      "prereq": [
        "ch1"
      ],
      "title": "Probability Topics",
      "desc": "Events, conditional probability, independence, and tables and trees to keep it straight."
    }
  ],
  "chat": {
    "sourcesDir": "../sources",
    "port": 8767
  },
  "sources": {
    "dir": "../sources",
    "rules": [
      {
        "match": "ch0?1",
        "pages": [
          "ch1"
        ]
      },
      {
        "match": "ch0?2",
        "pages": [
          "ch2"
        ]
      },
      {
        "match": "ch0?3",
        "pages": [
          "ch3"
        ]
      }
    ]
  },
  "style": {
    "noDash": true
  },
  "aiNotice": "This demo was written by AI from the OpenStax Statistics textbook (CC BY 4.0). It may contain mistakes; check against the cited sections."
};
