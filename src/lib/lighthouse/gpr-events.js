/**
 * The geopolitical events behind the global index's labelled peaks (Dec 16 2026).
 *
 * Each entry is keyed by the peak month the chart labels (findPeaks in
 * gpr-model.js picks exactly these six). `newsDate` is the first US trading
 * day on which the news could be priced: the event day when markets were
 * open, otherwise the next session. The sector figures for each event are
 * computed from that day (gpr-sectors.js); nothing here is a market number.
 *
 * Plain, factual summaries only. Keep them short: the side panel shows them
 * above the computed sector moves.
 */
export const GPR_EVENTS = [
  {
    month: '1991-01',
    title: 'Gulf War: Operation Desert Storm',
    short: 'Gulf War',
    eventDate: '1991-01-17',
    newsDate: '1991-01-17',
    newsNote: 'The air campaign began overnight; US markets opened on the news.',
    summary:
      'Five months after Iraq invaded Kuwait, a US-led coalition began an air campaign against Iraqi forces on the night of January 16 to 17, 1991. A ground offensive followed in late February and Kuwait was liberated within days.',
    themes: ['Oil supply', 'Middle East', 'Coalition war'],
  },
  {
    month: '2001-10',
    title: 'September 11 attacks and the war in Afghanistan',
    short: '9/11',
    eventDate: '2001-09-11',
    newsDate: '2001-09-17',
    newsNote:
      'US stock markets closed after the attacks and reopened on September 17, the first session that could price them.',
    summary:
      'Hijacked airliners struck the World Trade Center and the Pentagon on September 11, 2001, killing nearly 3,000 people. US-led strikes in Afghanistan began on October 7, which is why the index peaked in October.',
    themes: ['Terrorism', 'Air travel', 'War'],
  },
  {
    month: '2005-07',
    title: 'London transport bombings',
    short: '7/7 London',
    eventDate: '2005-07-07',
    newsDate: '2005-07-07',
    newsNote: 'The bombs went off during the London morning rush, before the US open.',
    summary:
      'Four suicide bombers attacked three London Underground trains and a bus on July 7, 2005, killing 52 people. It was the deadliest terrorist attack in Britain since Lockerbie.',
    themes: ['Terrorism', 'Europe'],
  },
  {
    month: '2022-03',
    title: 'Russia invades Ukraine',
    short: 'Ukraine',
    eventDate: '2022-02-24',
    newsDate: '2022-02-24',
    newsNote: 'The invasion began before dawn in Ukraine, ahead of the US open.',
    summary:
      'Russia launched a full-scale invasion of Ukraine on February 24, 2022. Western sanctions on Russia and disruption to energy, grain and metals supply followed; the index peaked in March as the war widened.',
    themes: ['Energy', 'Sanctions', 'Europe'],
  },
  {
    month: '2023-10',
    title: 'Hamas attack on Israel and the Gaza war',
    short: 'Israel and Gaza',
    eventDate: '2023-10-07',
    newsDate: '2023-10-09',
    newsNote: 'The attack came on a Saturday; Monday, October 9, was the first session.',
    summary:
      'Hamas attacked southern Israel on October 7, 2023, killing about 1,200 people and taking more than 200 hostages. Israel declared war and began a military campaign in Gaza.',
    themes: ['Middle East', 'War'],
  },
  {
    month: '2026-03',
    title: 'US and Israeli war with Iran',
    short: 'Iran war',
    eventDate: '2026-02-28',
    newsDate: '2026-03-02',
    newsNote: 'The strikes began on a Saturday; Monday, March 2, was the first session.',
    summary:
      'The United States and Israel launched joint strikes on Iran on February 28, 2026. Iran answered with missile and drone attacks across the region and disrupted shipping through the Strait of Hormuz, a route for about a fifth of globally traded oil.',
    themes: ['Oil supply', 'Middle East', 'Shipping'],
  },
];

export const eventForMonth = (month) => GPR_EVENTS.find((e) => e.month === month) || null;
