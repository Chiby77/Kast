/** Gated in-app bonus content, served only to entitled users. */

export function augustaResolution(p: { company: string; owner: string; state: string; days: number; dailyRate: number; year: number }) {
  const total = Math.round(p.days * p.dailyRate).toLocaleString('en-US');
  return `RESOLUTION OF THE BOARD OF DIRECTORS OF ${p.company.toUpperCase()}

Date: ____________________

The directors of ${p.company}, an S corporation organized in ${p.state}, adopt the following resolution:

WHEREAS, the corporation requires space to hold board meetings, planning sessions and team meetings during tax year ${p.year};

WHEREAS, ${p.owner || 'the shareholder'} owns a private residence suitable for those meetings;

WHEREAS, the board has reviewed written quotes for comparable local meeting space and finds a fair daily rate of $${p.dailyRate.toLocaleString('en-US')};

RESOLVED, that the corporation will rent the residence for up to ${p.days} days during ${p.year} (not more than 14 days in total under IRC §280A(g)), at $${p.dailyRate.toLocaleString('en-US')} per day, for a total not to exceed $${total};

RESOLVED FURTHER, that for each meeting the corporation will keep an agenda, attendee list and minutes, and will pay rent from the corporate account by check or bank transfer with an invoice on file;

RESOLVED FURTHER, that the corporation will deduct the rent as an ordinary and necessary business expense, and that the shareholder will keep the comparable-rate quotes with these minutes.

____________________________
Director / President

____________________________
Secretary

Keep with this resolution: two or three written quotes for comparable venues, the meeting agenda and minutes for each date, and the payment record. Talk to your CPA before using this strategy — it has to be a real business meeting at a fair rate.`;
}

/** Advisory Partner bonus: done-for-you 90-day existing client upgrade campaign. */
export function upgradeCampaign(firm: string, owner: string) {
  const sign = `${owner || 'Your CPA'}\n${firm}`;
  return {
    emails: [
      { day: 1, subject: 'A question about your salary this year', body: `Hi {first_name},\n\nQuick one. When we set up your S-Corp, we picked a salary. Most owners never revisit it, and the IRS's favourite S-Corp question is whether that salary is "reasonable" for the work you actually do.\n\nWe now run a short reasonable-compensation study for clients: your role split, local wage data, and a dated report you can hand over if anyone ever asks.\n\nWant me to run yours? Just reply "yes".\n\n${sign}` },
      { day: 2, subject: 'What we found for a client like you', body: `Hi {first_name},\n\nA client with about $220k in profit was paying herself a salary she'd picked three years ago. The study showed a defensible number about $18k lower, which kept roughly $2,700 more in her pocket this year, with the paperwork to back it.\n\nYour numbers will be different. That's the point of running them.\n\nReply "yes" and I'll put yours together this week.\n\n${sign}` },
      { day: 3, subject: 'The part nobody tells you about S-Corps', body: `Hi {first_name},\n\nAn S-Corp saves tax only if three things stay true all year: the salary is reasonable, payroll actually runs, and distributions follow profit. When a big quarter lands, the ratio drifts, and most owners don't notice until we file.\n\nThat's why we're moving clients to a simple quarterly check-in: four short reviews, a dated report each quarter, and a call before year-end to lower the bill while there's still time.\n\nI'll send the options tomorrow.\n\n${sign}` },
      { day: 4, subject: 'Three ways we can help this year', body: `Hi {first_name},\n\nHere's what we offer, so you can pick what fits:\n\n1. Salary study: one documented report for this year.\n2. Quarterly advisory: four reviews, a report each quarter, and a year-end planning call.\n3. Full service: quarterly advisory plus monthly bookkeeping and your 1120-S.\n\nYour study is included with 2 and 3. Reply with 1, 2 or 3 and I'll send a short proposal built from your own numbers.\n\n${sign}` },
      { day: 5, subject: 'Closing the calendar for this quarter', body: `Hi {first_name},\n\nWe keep the quarterly advisory group small so every client gets real attention. I'm finalising this quarter's list on Friday.\n\nIf you'd like a spot, reply "in" or book 15 minutes here: {booking_link}\n\nIf now isn't right, no problem. I'll check in next quarter.\n\n${sign}` },
    ],
    script: [
      'Open with their number: "Your study shows a reasonable salary of {salary}. You\'re currently at {current}."',
      'Show the gap in dollars: "That difference is about {savings} a year in tax, either kept or at risk."',
      'Name the risk plainly: "If the IRS asks, this report is your answer. Without it, it\'s a conversation."',
      'Offer three options from the proposal, and recommend one based on how much their income moves.',
      'Ask "Which of these feels right?", not "Do you want this?"',
    ],
    prompts: [
      'The one S-Corp number we check first every quarter',
      'What "reasonable compensation" actually means (in plain English)',
      'A client story: catching drift before it became a letter',
      'The Augusta Rule, explained in three sentences',
      'Paying your kids through the business: what changes in an S-Corp',
      'Why your salary should change when your income does',
      'Solo 401(k) vs SEP for S-Corp owners',
      'What to do the day an IRS envelope arrives',
      'Estimated taxes: the four dates and how to never miss one',
      'Distributions vs salary: the order money should leave the company',
      'Year-end moves that still work in December',
      'What we look at before you buy a truck through the business',
    ],
  };
}
