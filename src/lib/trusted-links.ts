import type { CategoryId } from "@/lib/categories";

export type TrustedLink = { title: string; url: string; about: string };

// Approved by the team. Answers may link only to these sites (US-11): the model
// picks from this list and never writes an address itself.
// General mode has no list of its own; it can use every link here.
export const TRUSTED_LINKS: Record<Exclude<CategoryId, "general">, readonly TrustedLink[]> = {
  mathematics: [
    {
      title: "Khan Academy: Math",
      url: "https://www.khanacademy.org/math",
      about: "Lessons and practice for all school levels",
    },
    {
      title: "OpenStax: Math",
      url: "https://openstax.org/subjects/math",
      about: "Free textbooks for secondary school and university",
    },
    {
      title: "Paul's Online Math Notes",
      url: "https://tutorial.math.lamar.edu/",
      about: "Algebra, calculus and differential equations",
    },
    {
      title: "Math is Fun",
      url: "https://www.mathsisfun.com/",
      about: "Simple explanations for beginners",
    },
  ],
  sciences: [
    {
      title: "Khan Academy: Science",
      url: "https://www.khanacademy.org/science",
      about: "Physics, chemistry and biology lessons",
    },
    {
      title: "OpenStax: Science",
      url: "https://openstax.org/subjects/science",
      about: "Free textbooks for secondary school and university",
    },
    {
      title: "PhET Interactive Simulations",
      url: "https://phet.colorado.edu/",
      about: "Interactive science and math simulations",
    },
    {
      title: "NASA Science",
      url: "https://science.nasa.gov/",
      about: "Space, Earth and climate",
    },
  ],
  languages: [
    {
      title: "BBC Learning English",
      url: "https://www.bbc.co.uk/learningenglish",
      about: "English lessons, grammar and vocabulary",
    },
    {
      title: "Cambridge Dictionary",
      url: "https://dictionary.cambridge.org/",
      about: "English definitions, grammar and translations",
    },
    {
      title: "Wiktionary",
      url: "https://www.wiktionary.org/",
      about: "Dictionary covering many languages",
    },
    {
      title: "TV5MONDE: Learn French",
      url: "https://apprendre.tv5monde.com/en",
      about: "French lessons and exercises",
    },
    {
      title: "DW Learn German",
      url: "https://learngerman.dw.com/",
      about: "German courses for all levels",
    },
  ],
  humanities_history: [
    {
      title: "Khan Academy: Arts and humanities",
      url: "https://www.khanacademy.org/humanities",
      about: "History, art and civics lessons",
    },
    {
      title: "OpenStax: Humanities",
      url: "https://openstax.org/subjects/humanities",
      about: "Free textbooks on history and philosophy",
    },
    {
      title: "Wikipedia",
      url: "https://www.wikipedia.org/",
      about: "General encyclopedia in many languages",
    },
    {
      title: "Smarthistory",
      url: "https://smarthistory.org/",
      about: "Art history and world cultures",
    },
    {
      title: "Stanford Encyclopedia of Philosophy",
      url: "https://plato.stanford.edu/",
      about: "Philosophy at university level",
    },
  ],
  computer_science: [
    {
      title: "MDN Web Docs",
      url: "https://developer.mozilla.org/",
      about: "HTML, CSS and JavaScript reference and guides",
    },
    {
      title: "The Python Tutorial",
      url: "https://docs.python.org/3/tutorial/",
      about: "Official introduction to Python",
    },
    {
      title: "freeCodeCamp",
      url: "https://www.freecodecamp.org/learn",
      about: "Free interactive programming courses",
    },
    {
      title: "W3Schools",
      url: "https://www.w3schools.com/",
      about: "Beginner tutorials for web and programming languages",
    },
    {
      title: "Harvard CS50",
      url: "https://cs50.harvard.edu/x/",
      about: "Introduction to computer science",
    },
  ],
};

const ALL_LINKS = Object.values(TRUSTED_LINKS).flat();
const WIKIPEDIA = "https://www.wikipedia.org/";

/** The links an answer may use. */
export function linksFor(category: CategoryId): readonly TrustedLink[] {
  return category === "general" ? ALL_LINKS : TRUSTED_LINKS[category];
}

/** Used when the model does not pick a valid link. */
export function defaultLink(category: CategoryId): string {
  return category === "general" ? WIKIPEDIA : TRUSTED_LINKS[category][0].url;
}

/** Looks up saved addresses, leaving out any that are no longer approved. */
export function findLinks(urls: string[]): TrustedLink[] {
  return urls.flatMap((url) => ALL_LINKS.find((link) => link.url === url) ?? []);
}
