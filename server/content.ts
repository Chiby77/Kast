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
