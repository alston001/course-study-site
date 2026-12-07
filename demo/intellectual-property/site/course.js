// Course settings, read by assets/app.js, assets/chat.js and tools/*.
// Keep the object valid JSON (double quotes, no trailing commas): the Python tools parse it.
window.COURSE_CONFIG = {
  "id": "oxip",
  "title": "Intellectual Property",
  "lang": "en",
  "moduleWord": "Chapter",
  "moduleLabel": "Ch",
  "modules": [
    {
      "id": "ch1",
      "title": "Patent Basics",
      "desc": "What a patent protects, what can be patented, and how an invention gets one."
    },
    {
      "id": "ch3",
      "n": 3,
      "prereq": [
        "ch1"
      ],
      "title": "Copyright Basics",
      "desc": "What copyright covers, how long it lasts, infringement and the fair use defense."
    },
    {
      "id": "ch4",
      "n": 4,
      "prereq": [
        "ch3"
      ],
      "title": "Trademark Basics",
      "desc": "Marks that tell buyers who made a product: distinctiveness, registration and infringement."
    }
  ],
  "chat": {
    "sourcesDir": "../sources",
    "port": 8768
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
        "match": "ch0?3",
        "pages": [
          "ch3"
        ]
      },
      {
        "match": "ch0?4",
        "pages": [
          "ch4"
        ]
      }
    ]
  },
  "style": {
    "noDash": true
  },
  "aiNotice": "This demo was written by AI from the OpenStax Introduction to Intellectual Property textbook (CC BY 4.0). It is a study aid, not legal advice, and it may contain mistakes; check against the cited sections."
};
