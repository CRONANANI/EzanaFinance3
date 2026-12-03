// src/lib/ezana-echo-article-post-quantum-portfolios-2026.js
// Ezana Echo article: the December 2nd, 2026 joint statement from Amazon,
// Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle backing
// the U.S. call to move to NIST's post-quantum cryptography standards, and
// what the migration means for portfolios and the broader market.
//
// Sources (all public, checked December 3rd, 2026):
// - Joint statement text: openai.com/index/joint-statement-post-quantum-cryptography (dated Dec 2, 2026),
//   also posted on anthropic.com; "guidance issued" links to the CISA page
//   "Joint statement on recent advances in cryptographic and cybersecurity capabilities".
// - ONCD / NSA / CISA joint statement of Dec 2, 2026 and the NSA advice to National
//   Security Systems: as reported by OfficeChai and Altcoin Buzz, Dec 2 to 3, 2026.
// - Anthropic's four lattice papers (Nov 30, 2026) and the Cryptography Incident Review
//   Group (21 experts): MIT Technology Review, Al Jazeera, The Quantum Insider, CIO.
// - Cloudflare CEO Matthew Prince's post on X: Productwatch, Dec 2, 2026.
// - Qubit estimates: CSO Online (Google Quantum AI, May 2025: under 1 million noisy qubits
//   for about a week; 2019 estimate 20 million; 2012 estimate about 1 billion); The Defiant;
//   SecurityWeek (Google, March 2026: ECC-256 under 500,000 physical qubits, down from about
//   10 million); postquantum.com and Ground News (Oratomic, Caltech and UC, March 31, 2026:
//   RSA-2048 with about 102,000 qubits in about 97 days, 11,000 to 13,300 in space-efficient
//   designs; ECC-256 with about 26,000 qubits in about 10 days); The New Stack (today's
//   machines about 1,000 to 1,500 physical qubits).
// - Company deadlines: CoinDesk (Google 2029, March 2026), Cloudflare blog (2029 since
//   April 2026; over two-thirds of browser traffic post-quantum encrypted), The New Stack
//   (Microsoft 2029). Cloudflare carries roughly 20% of web traffic (CyberScoop).
// - Executive Order 14412 (June 22, 2026), OMB M-26-15 (June 24, 2026; plans due Oct 22,
//   2026), FAR contractor deadline Dec 31, 2030, Commerce pilot by Dec 31, 2027:
//   whitehouse.gov, Federal Register 2026-12909, Zscaler, Infosecurity Magazine.
// - NIST IR 8547 final (Oct 27, 2026): deprecate after 2030, disallow after 2035, including
//   RSA-3072, P-256 and Ed25519; ML-KEM-768 default: NIST, Help Net Security, Encryption
//   Consulting. FIPS 203, 204 and 205 published August 2024.
// - Bitcoin: Bernstein (April 2026: 3 to 5 years to prepare; BIP-360 would still leave about
//   8% of supply in inactive addresses exposed; a $1.5 trillion asset) via Cointelegraph and
//   Binance Square; Bitcoin Security Consortium (July 23, 2026: nine firms including Strategy,
//   BlackRock and Coinbase, $15 million over three years) via The Block and Decrypt;
//   BIP-360 (February 2026) and BIP-361 (April 2026) via Cryptopolitan.
// - Market size: MarketsandMarkets (an estimate): $0.60B in 2026 to $3.80B in 2031, 44.5% CAGR;
//   named leaders NXP, Thales, AWS, IDEMIA, Palo Alto Networks, DigiCert.
// - China A-share quantum-security stocks hitting limit-up on Dec 3, 2026: BigGo Finance.
// - The August 27th, 2026 cyber-defense letter (116 signatories): The Quantum Insider / QNu Labs.

export const postQuantumPortfolios2026 = {
  id: 'post-quantum-portfolios-2026',
  title:
    'The Great Lock Change: What Big Tech’s Post-Quantum Pact Means for Your Portfolio and the Broader Market',
  excerpt:
    'Eight of the largest technology companies backed the U.S. call to replace today’s encryption with post-quantum standards on December 2nd. Federal systems must switch key exchange by 2030, NIST retires RSA and elliptic curves by 2035, and the bill lands on banks, cloud providers, security vendors and Bitcoin.',
  heroImage: {
    src: '/images/ezana-echo/post-quantum-portfolios-2026-hero.png',
    alt: 'A small silhouetted figure walks toward a glowing blue keyhole cut into a bright green circuit board, framed by an arch against a dark field of circuit traces',
    caption:
      'The locks on the internet are being changed before anyone has the key that opens them. On December 2nd, 2026, Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle asked every organization to move faster.',
  },
  contentBlocks: [
    {
      type: 'paragraph',
      text: 'On December 2nd, 2026, eight companies that run much of the internet, Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle, signed a short joint statement backing U.S. government guidance to move to [[kw:post-quantum-cryptography]]post-quantum cryptography[[/kw]] and to “accelerate the migration as soon as possible.” In plain terms, the locks that protect passwords, payments and private messages are being replaced before a computer exists that can pick them. The statement sets no date of its own, but the dates around it are already written down: federal high-value systems must switch key exchange by December 31st, 2030, and NIST will disallow RSA and elliptic-curve cryptography after 2035. For investors, that turns a physics debate into a nine-year compliance cycle with identifiable spenders, sellers and one very exposed asset.',
    },
    {
      type: 'stat-grid',
      stats: [
        {
          label: 'Companies signing the statement',
          value: '8',
          change: 'December 2nd, 2026',
        },
        {
          label: 'Federal key-exchange deadline',
          value: '2030',
          change: 'Executive Order 14412 · Dec 31st',
        },
        {
          label: 'RSA and ECC disallowed by NIST',
          value: '2035',
          change: 'Deprecated after 2030 · NIST IR 8547',
        },
        {
          label: 'Qubits to break RSA-2048 (2026 design)',
          value: '~102K',
          change: 'Down from ~20M in 2019',
        },
      ],
    },
    {
      type: 'heading',
      text: 'What the eight companies actually signed',
      level: 2,
    },
    {
      type: 'paragraph',
      text: 'The statement runs to two sentences. It endorses guidance published the same day by the White House Office of the National Cyber Director, the National Security Agency and the Cybersecurity and Infrastructure Security Agency, which said recent advances in artificial intelligence “do not present an immediate and widespread threat” to the cryptography in use today, while urging industry and government to upgrade quickly. The NSA went further for the systems it oversees, advising National Security Systems to immediately accelerate their move to the new standards. The eight signatories pledged to help organizations and governments make the change across the internet, which matters because together they operate most of the cloud capacity, browsers, phones and content networks where the change has to happen.',
    },
    {
      type: 'paragraph',
      text: 'The trigger was a week of cryptography news. On November 30th, Anthropic published four research papers, produced with unreleased Claude models, describing a quantum algorithm that attacks the mathematics behind ML-KEM and ML-DSA, two of the three standards NIST finalized in August 2024, faster than earlier methods. The result applies only to key sizes far larger than any used in practice, and Anthropic said it has no real-world consequences for today’s systems. A newly formed Cryptography Incident Review Group of 21 experts agreed, and [[person:chris-peikert]]Chris Peikert[[/person]] of the University of Michigan noted the attack would need an absurdly large, perfectly efficient computer. Both Anthropic and the review group still recommended speeding up the switch, because delay prolongs reliance on algorithms that a quantum computer is known to break.',
    },
    {
      type: 'quote',
      text: 'Do not ignore this.',
      source: 'Matthew Prince, chief executive of Cloudflare, on X, December 2nd, 2026',
    },
    {
      type: 'paragraph',
      text: 'The urgency comes from a threat that is already in motion. Under [[kw:harvest-now-decrypt-later]]harvest now, decrypt later[[/kw]], an attacker records encrypted traffic today and waits for a machine that can open it, so medical records, trade secrets and diplomatic cables with a 10-year shelf life are effectively exposed now. [[person:matthew-prince]]Matthew Prince[[/person]], whose company carries roughly 20% of web traffic, put it in four words on X. Cloudflare says more than two-thirds of browser traffic reaching its network is already protected by post-quantum encryption, which shows the encryption half of the job can move fast. The harder half, digital signatures that prove a server, a bank or a software update is genuine, has only just begun.',
    },
    {
      type: 'heading',
      text: 'Why the deadlines moved: the cost of breaking the lock collapsed',
      level: 2,
    },
    {
      type: 'paragraph',
      text: 'Everything in this story rests on one number: how many qubits a quantum computer needs to run [[kw:shors-algorithm]]Shor’s algorithm[[/kw]] against the encryption in use today. In 2012, published estimates for breaking 2048-bit RSA ran to about 1 billion physical qubits. By 2019 the figure was about 20 million, and in May 2025 Google Quantum AI showed a machine with fewer than 1 million noisy qubits could do it in about a week. Then, on March 31st, 2026, a team from Oratomic, Caltech and the University of California published neutral-atom designs that would need roughly 102,000 qubits for about 97 days, or 11,000 to 13,300 qubits on a far slower schedule.',
    },
    {
      type: 'revision-ledger',
      figureLabel: 'FIG. 1 · THE PRICE OF A BROKEN LOCK',
      kicker:
        'ESTIMATED PHYSICAL QUBITS NEEDED TO BREAK TODAY’S PUBLIC-KEY CRYPTOGRAPHY, MILLIONS · HOLLOW = EARLIER ESTIMATE, FILLED = NEWER ESTIMATE · SQUARE-ROOT SCALE SO SMALL NUMBERS STAY VISIBLE · CLICK A ROW FOR THE RECORD',
      hint: 'Every revision ran the same way: down. Today’s largest machines run about 1,000 to 1,500 physical qubits.',
      source:
        'Google Quantum AI (2019, May 2025, March 2026) as reported by CSO Online, The Defiant and SecurityWeek; Oratomic, Caltech and UC (March 31st, 2026) as reported by postquantum.com and Ground News; machine sizes per The New Stack, July 2026. Different hardware designs, so rows compare estimates, not machines.',
      scale: 'sqrt',
      unit: 'M qubits',
      rows: [
        {
          label: 'RSA-2048, 2019 → 2025',
          sub: 'Google Quantum AI, superconducting',
          before: 20,
          after: 1,
          beforeDisplay: '~20M',
          afterDisplay: '<1M',
          delta: -19,
          deltaDisplay: '-95%',
          favorable: 'up',
          record:
            'The 2019 estimate called for about 20 million noisy qubits running for about eight hours. The May 2025 Google Quantum AI preprint cut that to fewer than 1 million qubits running for about a week, a twentyfold reduction from better algorithms, error correction and arithmetic.',
        },
        {
          label: 'RSA-2048, 2025 → 2026',
          sub: 'Oratomic, Caltech and UC, neutral atoms',
          before: 1,
          after: 0.102,
          beforeDisplay: '<1M',
          afterDisplay: '~102K',
          delta: -0.898,
          deltaDisplay: '-90%',
          favorable: 'up',
          record:
            'The March 31st, 2026 designs use reconfigurable neutral-atom qubits. A parallelized machine of about 102,000 qubits would factor a 2048-bit RSA key in about 97 days; space-efficient versions need 11,000 to 13,300 qubits but run far longer.',
        },
        {
          label: 'ECC-256, earlier → 2026',
          sub: 'Google Quantum AI, the curve behind Bitcoin',
          before: 10,
          after: 0.5,
          beforeDisplay: '~10M',
          afterDisplay: '<500K',
          delta: -9.5,
          deltaDisplay: '-95%',
          favorable: 'up',
          record:
            'Google’s March 2026 whitepaper estimated an attack on 256-bit elliptic-curve cryptography, the signature scheme used by Bitcoin and Ethereum, could run in minutes on fewer than 500,000 physical qubits, down from roughly 10 million.',
        },
        {
          label: 'ECC-256, superconducting → neutral atoms',
          sub: 'Oratomic, Caltech and UC',
          before: 0.5,
          after: 0.026,
          beforeDisplay: '<500K',
          afterDisplay: '~26K',
          delta: -0.474,
          deltaDisplay: '-95%',
          favorable: 'up',
          record:
            'The same March 2026 neutral-atom work put an ECC-256 break at about 26,000 qubits over about 10 days: fewer qubits than Google’s design, traded for a much slower clock.',
        },
      ],
      verdict:
        'No machine can do any of this yet. The gap between the estimates and the hardware is what shrank, and it shrank by about two orders of magnitude in seven years.',
    },
    {
      type: 'paragraph',
      text: 'The machines are not there. The largest devices of 2026 run about 1,000 to 1,500 physical qubits, and none has run Shor’s algorithm on a real key. What changed is the distance between the hardware and the target, which closed by roughly 200 times in seven years. That is why Google set a 2029 deadline for its own migration in March 2026, Cloudflare moved its target for full post-quantum security to 2029 in April, and Microsoft committed its products and services to the same year. [[person:mark-russinovich]]Mark Russinovich[[/person]], Microsoft Azure’s chief technology officer, said advances in quantum research had shifted the risk horizon for everyone. The engineers who would carry the cost of a late migration have stopped treating [[kw:q-day]]Q-Day[[/kw]] as a 2040s problem.',
    },
    {
      type: 'heading',
      text: 'The federal clock is now written down',
      level: 2,
    },
    {
      type: 'paragraph',
      text: 'Washington turned the guidance into deadlines over six months. Executive Order 14412, signed on June 22nd, 2026, requires federal agencies to move their high-value and high-impact systems to post-quantum key establishment by December 31st, 2030 and to post-quantum signatures by December 31st, 2031, four years ahead of the previous 2035 target. The Office of Management and Budget’s memorandum M-26-15 followed two days later, and agency migration plans were due on October 22nd. On October 27th, NIST finalized its transition plan, IR 8547, which deprecates every quantum-vulnerable public-key algorithm after 2030 and disallows them after 2035, including RSA-3072, P-256 and Ed25519, which the 2024 draft had spared. The replacement for key exchange is [[kw:ml-kem]]ML-KEM[[/kw]], with the 768-bit parameter set as the recommended default.',
    },
    {
      type: 'wall-timeline',
      figureLabel: 'FIG. 2 · THE MIGRATION CLOCK',
      kicker:
        'U.S. POST-QUANTUM DEADLINES AND COMPANY TARGETS · 2024 – 2036 · FRACTIONAL-YEAR MARKERS. CLICK ANY PLAQUE FOR THE RECORD.',
      hint: 'Click a plaque for its record. Green: the federal key-exchange window, to December 31st, 2030. Orange: the deprecation window before RSA and ECC are disallowed.',
      source:
        'NIST (FIPS 203–205, August 2024; IR 8547, October 27th, 2026); Executive Order 14412 and Federal Register 2026-12909; OMB M-26-15; company announcements from Google, Cloudflare and Microsoft (2026); joint statement, December 2nd, 2026.',
      startYear: 2024,
      endYear: 2036,
      windows: [
        {
          id: 'migration',
          label: 'Federal migration window',
          from: 2026.47,
          to: 2030.99,
          color: 'var(--echo-chart-green)',
        },
        {
          id: 'deprecation',
          label: 'RSA and ECC deprecated',
          from: 2031,
          to: 2035.99,
          color: 'var(--echo-chart-orange)',
        },
      ],
      plaques: [
        {
          year: 2024.62,
          lane: 0,
          label: 'Aug 2024',
          detail:
            'NIST publishes its first three post-quantum standards: FIPS 203 (ML-KEM) for key establishment and FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA) for digital signatures.',
        },
        {
          year: 2026.47,
          lane: 1,
          label: 'Jun 22, 2026',
          detail:
            'Executive Order 14412 accelerates the federal migration from 2035 to 2030 for key establishment and 2031 for signatures, and gives agencies 30 days to name a migration lead.',
        },
        {
          year: 2026.82,
          lane: 2,
          label: 'Oct 27, 2026',
          detail:
            'NIST finalizes IR 8547: quantum-vulnerable public-key algorithms are deprecated after 2030 and disallowed after 2035, at every key size.',
        },
        {
          year: 2026.92,
          lane: 0,
          label: 'Dec 2, 2026',
          detail:
            'Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle back the U.S. guidance and pledge to help implement the change across the internet.',
        },
        {
          year: 2029.5,
          lane: 2,
          label: '2029',
          detail:
            'Google, Cloudflare and Microsoft target full post-quantum migration of their own products and services, a year ahead of the federal key-exchange deadline.',
        },
        {
          year: 2030.99,
          lane: 0,
          label: 'Dec 31, 2030',
          detail:
            'Federal high-value and high-impact systems must use post-quantum key establishment, and covered federal contractors must comply with NIST’s post-quantum FIPS.',
        },
        {
          year: 2031.99,
          lane: 1,
          label: 'Dec 31, 2031',
          detail:
            'Federal high-value and high-impact systems must use post-quantum digital signatures.',
        },
        {
          year: 2035.99,
          lane: 2,
          label: '2035',
          detail:
            'RSA, Diffie-Hellman and elliptic-curve cryptography are disallowed under NIST standards and guidelines.',
        },
      ],
    },
    {
      type: 'paragraph',
      text: 'The deadline that reaches furthest into the private sector sits in procurement. The executive order directs an amendment to the Federal Acquisition Regulation requiring covered contractors to comply with NIST’s post-quantum standards by December 31st, 2030, so every software, cloud and network vendor selling to Washington inherits the federal clock. NIST’s standards are also the global default: banks, card networks and hospitals that never sell to the government still follow them because auditors, insurers and foreign regulators do. A deadline written for federal agencies and their contractors therefore becomes a deadline for the companies in most diversified portfolios, which is the real significance of eight giants endorsing it in public.',
    },
    {
      type: 'heading',
      text: 'Where the exposure sits in a portfolio',
      level: 2,
    },
    {
      type: 'paragraph',
      text: 'The migration sorts listed companies into three groups. The first spends: banks, insurers, payment networks and any enterprise holding long-lived secrets must inventory every place cryptography lives and replace it, a job that touches certificates, hardware security modules, VPNs, payment terminals and code signing. The second sells: security vendors, certificate authorities and chip makers that embed cryptography in hardware. MarketsandMarkets, a research firm, estimates the post-quantum cryptography market will grow from $0.60 billion in 2026 to $3.80 billion by 2031, a [[kw:compound-annual-growth-rate]]compound annual growth rate[[/kw]] of 44.5%, and names NXP Semiconductors, Thales, AWS, IDEMIA, Palo Alto Networks and DigiCert among its leaders. The third group is exposed, and the clearest example has no company behind it at all.',
    },
    {
      type: 'dossier-table',
      figureLabel: 'FIG. 3 · WHO PAYS, WHO SELLS, WHO IS EXPOSED',
      kicker:
        'PORTFOLIO SEGMENT · HOW THE MIGRATION REACHES IT · ANCHOR FACT · WHAT TO WATCH · QUALITATIVE MAP, NOT A RANKING OR A RECOMMENDATION. CLICK A ROW FOR THE RECORD.',
      hint: 'Six segments, expand a row for the record.',
      source:
        'Joint statement, December 2nd, 2026; Executive Order 14412; NIST IR 8547; MarketsandMarkets (estimate); Cloudflare; Bernstein (April 2026) via Cointelegraph; Bitcoin Security Consortium (July 2026) via The Block; company announcements.',
      headers: ['Segment', 'How the migration reaches it', 'Anchor', 'What to watch', ''],
      rows: [
        {
          name: 'Bitcoin and crypto',
          tag: 'EXPOSED',
          role: 'Ownership is proven with elliptic-curve signatures, the scheme the 2026 estimates put within about 26,000 to 500,000 qubits.',
          anchor: '~8% of BTC supply in inactive addresses',
          keyRisk:
            'Upgrades need broad agreement among users, miners and developers, and coins whose owners never move them cannot be upgraded.',
          dossier: [
            {
              label: 'Upgrade path',
              text: 'BIP-360 entered the Bitcoin proposals repository in February 2026 and BIP-361, a plan to phase out the current signatures, followed in April. Bernstein estimated Bitcoin has three to five years to prepare and said a BIP-360 soft fork would still leave about 8% of supply in inactive addresses exposed.',
            },
            {
              label: 'Who is paying',
              text: 'Nine firms including Strategy, BlackRock and Coinbase formed the Bitcoin Security Consortium on July 23rd, 2026, pledging $15 million over three years, with post-quantum cryptography as the first priority.',
            },
          ],
        },
        {
          name: 'Banks and payments',
          tag: 'SPENDERS',
          role: 'The largest holders of long-lived secrets and signing keys: card rails, payment terminals, interbank messaging and customer authentication.',
          anchor: 'Signatures by 2031 for federal systems',
          keyRisk:
            'Hardware in the field, from card terminals to ATMs, is replaced on multi-year cycles that can run past 2030.',
          dossier: [
            {
              label: 'Why it costs',
              text: 'Post-quantum signatures and keys are larger than the RSA and elliptic-curve ones they replace, so systems built around small certificates need redesign, testing and staged rollouts, not a patch.',
            },
          ],
        },
        {
          name: 'Security software',
          tag: 'SELLERS',
          role: 'Firewalls, VPNs, secure access and certificate management all have to ship post-quantum versions and help customers find what to replace.',
          anchor: '$0.60B → $3.80B market, 2026–2031 (estimate)',
          keyRisk:
            'Hyperscalers and browsers give much of the encryption half away for free, so paid demand concentrates in discovery, migration services and signatures.',
          dossier: [
            {
              label: 'Named leaders',
              text: 'MarketsandMarkets lists NXP Semiconductors, Thales, AWS, IDEMIA, Palo Alto Networks, ST Engineering and DigiCert among the top post-quantum vendors.',
            },
          ],
        },
        {
          name: 'Cloud and platforms',
          tag: 'SIGNATORIES',
          role: 'Amazon, Apple, Google, Microsoft and Oracle carry the change into browsers, phones, operating systems and cloud services, and sell the tools to everyone else.',
          anchor: 'Google, Microsoft, Cloudflare target 2029',
          keyRisk:
            'Migration is a cost centre for the platforms themselves; the revenue arrives through cloud and security consumption, not a line item.',
          dossier: [
            {
              label: 'Progress',
              text: 'Cloudflare says more than two-thirds of browser traffic to its network already uses post-quantum encryption, and most of its products support post-quantum key agreement.',
            },
          ],
        },
        {
          name: 'Hardware security',
          tag: 'SELLERS',
          role: 'Secure elements, smart cards, payment chips and hardware security modules hold keys in silicon that must be redesigned for the new algorithms.',
          anchor: 'Quantum-safe hardware is the largest segment in 2026 (estimate)',
          keyRisk:
            'Chip redesigns run on long cycles, and the 2030 to 2035 window compresses demand into a few product generations.',
          dossier: [
            {
              label: 'Segment share',
              text: 'MarketsandMarkets expects quantum-safe hardware to take about 35.1% of the post-quantum market in 2026, the largest single segment.',
            },
          ],
        },
        {
          name: 'Quantum computing stocks',
          tag: 'SENTIMENT',
          role: 'Pure plays such as IonQ trade on the same headlines, but the migration is a cost for everyone else, not revenue for them.',
          anchor: 'Machines of ~1,000 to 1,500 qubits today',
          keyRisk:
            'A faster migration lowers the payoff of breaking encryption; the commercial case for quantum computers rests on chemistry, materials and optimization.',
          dossier: [
            {
              label: 'Read-across',
              text: 'On December 3rd, 2026, quantum-technology and cybersecurity stocks in China’s A-share market surged to their daily limit in afternoon trading after the joint statement, according to BigGo Finance.',
            },
          ],
        },
      ],
    },
    {
      type: 'paragraph',
      text: 'Bitcoin deserves the closest look because it cannot outsource the upgrade. Every coin is secured by an elliptic-curve signature, and any address that has ever spent reveals the public key an attacker would need, which is why Google’s March 2026 estimate of under 500,000 qubits landed hard in crypto markets. The fix requires a [[kw:soft-fork]]soft fork[[/kw]] that users, miners and developers must agree on, and Bernstein estimated in April that about 8% of supply sits in inactive addresses that would stay exposed even after BIP-360. For an asset Bernstein valued at $1.5 trillion, the joint statement does not change the math, but it does change the calendar: when the companies that run the rest of the internet commit to 2029, a network still debating its upgrade looks slow.',
    },
    {
      type: 'paragraph',
      text: 'On the selling side, the encryption half of the job is already being commoditized. Cloudflare switched on post-quantum encryption for every website and API on its network in 2022 and says it has spent eight years weaving the new algorithms into its backbone, and the cloud platforms that signed the statement ship the same protection inside their own services. That leaves paid demand concentrated where the work is slow and specific: finding every algorithm an organization uses, replacing certificates and signing keys, and redesigning hardware. MarketsandMarkets expects quantum-safe hardware to be the largest single segment in 2026, at about 35.1% of the market, because a key stored in a chip cannot be patched the way software can. For investors, that points the opportunity at certificate authorities, hardware security vendors and migration services rather than at the encryption itself.',
    },
    {
      type: 'cta-callout',
      headline: 'See which of your holdings carry the migration bill',
      body: 'Ezana’s market analysis pages track the cloud platforms, security vendors, chip makers and payment networks in this story with live prices, fundamentals and sector context, so you can see how much of your portfolio sits in the spenders, the sellers and the exposed.',
      ctaLabel: 'Open market analysis',
      ctaHref: '/market-analysis',
      ctaAuthGate: true,
    },
    {
      type: 'heading',
      text: 'The broader market: a compliance cycle, not a crash',
      level: 2,
    },
    {
      type: 'paragraph',
      text: 'For the broader market, the closest analogy is a compliance cycle with a hard end date, not a sudden shock. The budget lines are real but modest next to overall technology spending: even the most aggressive research estimate puts the dedicated post-quantum market at $3.80 billion in 2031, a rounding error beside the hundreds of billions the largest platforms spend on data centres each year. The larger cost is labour and time, because organizations first have to find every algorithm in use. That is the case for [[kw:crypto-agility]]crypto-agility[[/kw]], designing systems so an algorithm can be swapped without rebuilding them, which the review group urged after Anthropic’s November 30th papers lowered confidence in the structured lattices behind ML-KEM.',
    },
    {
      type: 'paragraph',
      text: 'The risk to portfolios is uneven timing, not one event. Spending by banks, insurers and governments ramps toward 2030 and peaks before 2035, which favours vendors with recurring migration and certificate revenue over one-off product sales. Firms holding long-lived secrets carry a liability that grows each year they delay, because harvested data does not expire. And the August 27th, 2026 letter, in which 116 companies including most of the December signatories called for a collective cyber defense surge against AI-driven attacks, shows the post-quantum migration now sits inside a wider security budget cycle that artificial intelligence is accelerating on its own.',
    },
    {
      type: 'heading',
      text: 'The verdict and what would change it',
      level: 2,
    },
    {
      type: 'paragraph',
      text: 'The base case is an orderly, expensive migration completed largely on schedule: federal key exchange by 2030, signatures by 2031 and most commercial traffic before NIST disallows the old algorithms in 2035, with security software, certificate authorities and hardware security vendors capturing a market growing at about 44.5% a year by one estimate. The bear case for the wider market is a lattice result that Anthropic’s papers hint at but do not deliver: a practical attack on ML-KEM at real key sizes would force a second migration to unstructured schemes such as FrodoKEM, which Chris Peikert noted Anthropic did not advance against. Two measurable signals would change this verdict: a quantum machine factoring a meaningful RSA key, or NIST reopening ML-KEM before 2030.',
    },
    {
      type: 'callout',
      label: 'The falsification threshold',
      value: '2 signals',
      context:
        'A quantum computer that factors an RSA key of real size, or NIST revising ML-KEM before 2030, would move the timetable for every segment in FIG. 3 at once.',
    },
    {
      type: 'paragraph',
      text: 'For investors, the practical reading is to treat the next nine years as a scheduled cost transfer. The platforms that signed the statement, Amazon (AMZN), Apple (AAPL), Alphabet (GOOGL), Microsoft (MSFT) and Oracle (ORCL), absorb the engineering and sell the tooling; Cloudflare (NET), Palo Alto Networks (PANW) and NXP Semiconductors (NXPI) sit on the selling side; Coinbase (COIN) and Strategy carry the exposure of the crypto ecosystem; and quantum pure plays such as IonQ (IONQ) move on the headlines without a share of the spending. The bear case is a second, faster migration; the base case is a decade of steady bills that reward the companies already shipping the new locks.',
    },
    {
      type: 'cta-callout',
      headline: 'Ask Sonar how exposed your companies are',
      body: 'Ezana Sonar reads filings, government contracts and market data together. Ask it which companies discuss post-quantum migration in their risk factors, which security vendors hold federal contracts that the 2030 rule touches, or how a holding’s cybersecurity spending has moved.',
      ctaLabel: 'Open Ezana Sonar',
      ctaHref: '/datasets/sonar',
      ctaAuthGate: false,
    },
  ],
  author: 'Ezana Finance Editorial',
  category: 'tech-founders',
  subcategory: 'Cybersecurity',
  meta: {
    sectors: ['Information Technology', 'Financials', 'Communication Services'],
    industries: [
      'Systems Software',
      'Internet Services & Infrastructure',
      'Semiconductors',
      'Transaction & Payment Processing Services',
    ],
    institutions: [
      'Amazon',
      'Anthropic',
      'Apple',
      'Cloudflare',
      'Google',
      'Microsoft',
      'OpenAI',
      'Oracle',
      'Oratomic',
      'Caltech',
      'Bernstein',
      'Bitcoin Security Consortium',
      'Strategy',
      'BlackRock',
      'Coinbase',
      'MarketsandMarkets',
      'Palo Alto Networks',
      'NXP Semiconductors',
      'Thales',
      'IonQ',
    ],
    government: [
      'National Institute of Standards and Technology',
      'Office of the National Cyber Director',
      'National Security Agency',
      'Cybersecurity and Infrastructure Security Agency',
      'Office of Management and Budget',
      'Department of Commerce',
    ],
    geos: ['United States', 'China'],
    assetClasses: ['Equities', 'Crypto'],
    themes: ['Cybersecurity', 'Quantum Computing', 'Regulation', 'Artificial Intelligence'],
    // investors: no investor's holdings are discussed in the text.
    investors: [],
    // datasets: the article cites no Ezana dataset.
    datasets: [],
    // markets: no specific exchange venue is analysed beyond a one-line A-share read-across.
    markets: [],
  },
  tickers: ['AMZN', 'AAPL', 'GOOGL', 'MSFT', 'ORCL', 'NET', 'PANW', 'NXPI', 'COIN', 'IONQ'],
  entities: {
    people: [
      {
        id: 'chris-peikert',
        label: 'Chris Peikert',
        role: 'Cryptographer, University of Michigan',
      },
      { id: 'matthew-prince', label: 'Matthew Prince', role: 'Chief executive, Cloudflare' },
      {
        id: 'mark-russinovich',
        label: 'Mark Russinovich',
        role: 'Chief technology officer, Microsoft Azure',
      },
    ],
    terms: [
      { id: 'post-quantum-cryptography', label: 'Post-Quantum Cryptography' },
      { id: 'harvest-now-decrypt-later', label: 'Harvest Now, Decrypt Later' },
      { id: 'shors-algorithm', label: 'Shor’s Algorithm' },
      { id: 'q-day', label: 'Q-Day' },
      { id: 'ml-kem', label: 'ML-KEM' },
      { id: 'compound-annual-growth-rate', label: 'Compound Annual Growth Rate' },
      { id: 'soft-fork', label: 'Soft Fork' },
      { id: 'crypto-agility', label: 'Crypto-Agility' },
    ],
  },
  readTime: 10,
  publishedAt: '2026-12-03',
  listMeta: 'Dec 3rd, 2026',
  featured: false,
  likes: 0,
  comments: 0,
  reads: 0,
  status: 'published',
};
