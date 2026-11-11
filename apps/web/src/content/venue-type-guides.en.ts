/**
 * English editorial content for programmatic SEO pages (`/en/[city]/[type]`).
 * Mirrors `venue-type-guides.ts`; written for English-speaking parents
 * (residents and visitors) rather than translated word for word.
 */
import type { SeoVenueType } from '@/lib/venue-meta';
import type { VenueTypeGuide } from './venue-type-guides';

export const VENUE_TYPE_GUIDES_EN: Record<SeoVenueType, VenueTypeGuide> = {
  restaurant: {
    plural: 'kid-friendly restaurants',
    navLabel: 'Restaurants',
    intro:
      'Eating out with children is far more relaxed when there is a high chair, a kids’ menu and a corner to play in while the food arrives. The restaurants on this page are ranked by parent reviews and by their cleanliness and safety scores.',
    checklistTitle: 'What to look for in a restaurant',
    checklist: [
      'Ask ahead whether high chairs and children’s portions are available.',
      'A toilet with a baby changing table makes a big difference for under-twos.',
      'If there is a play corner, check that you can see it from your table.',
      'Allergen information printed on the menu is a good sign.',
    ],
    faqs: [
      {
        question: 'Do kid-friendly restaurants need a reservation?',
        answer:
          'Weekend lunchtimes and restaurants with gardens fill up quickly. If you are a large family or need a high chair, calling ahead is a good idea.',
      },
      {
        question: 'How can I tell whether a restaurant is stroller-friendly?',
        answer:
          'Check “Wheelchair and stroller access” in the Facilities section of the venue page. Parents help us keep this information up to date.',
      },
    ],
  },
  cafe: {
    plural: 'kid-friendly cafés',
    navLabel: 'Cafés',
    intro:
      'Cafés where children can play safely while parents finish a coffee are one of the easiest short breaks. We show play areas, nursing corners and stroller access for every venue.',
    checklistTitle: 'What to look for in a café',
    checklist: [
      'The play area should be visible from where you sit.',
      'Hot drinks should be served away from where children run around.',
      'Look for a nursing chair or a quiet corner.',
    ],
    faqs: [
      {
        question: 'Do kid-friendly cafés charge for the play area?',
        answer:
          'Some cafés charge separately for the play area, others include it. The price range is on the venue card and details are on the venue page.',
      },
      {
        question: 'Which cafés suit babies?',
        answer:
          'On the Explore page, choose “Ages 0–2” and check the baby changing room information to find baby-friendly cafés quickly.',
      },
    ],
  },
  park: {
    plural: 'parks for children',
    navLabel: 'Parks',
    intro:
      'Parks are free and the easiest way for children of any age to burn off energy. We list shade, toilets and parking so you can tell which park suits you before you set off.',
    checklistTitle: 'What to look for in a park',
    checklist: [
      'Play areas split by age group are safer for younger children.',
      'In summer, check for shade and drinking water.',
      'Nearby toilets matter, especially during potty training.',
    ],
    faqs: [
      {
        question: 'Are parks open in the evening?',
        answer:
          'Most parks stay open late, but playground lighting varies. Opening hours are shown on each venue page.',
      },
      {
        question: 'How do I find parks for a picnic?',
        answer:
          'Venue descriptions mention picnic tables and lawns. You can also type “piknik” (picnic) into the search box.',
      },
    ],
  },
  playground: {
    plural: 'playgrounds',
    navLabel: 'Playgrounds',
    intro:
      'Playgrounds are the most practical choice for a quick outing. We combine parents’ experiences with details such as surfacing, age-appropriate equipment and inclusive play features.',
    checklistTitle: 'What to look for in a playground',
    checklist: [
      'Rubber or sand surfacing is much safer than hard ground for falls.',
      'For toddlers, look for low slides and baby swings.',
      'A fence between the playground and traffic is an important safety feature.',
    ],
    faqs: [
      {
        question: 'Are there playgrounds for children with disabilities?',
        answer:
          'We mention inclusive play equipment in venue descriptions. Accessibility details are in the Facilities section.',
      },
      {
        question: 'How do you rate playground cleanliness?',
        answer:
          'Parents rate cleanliness separately when they leave a review. The category scores on each venue page are the average of those ratings.',
      },
    ],
  },
  museum: {
    plural: 'museums for kids',
    navLabel: 'Museums',
    intro:
      'Hands-on exhibits and workshops turn a museum visit from a chore into an adventure. See which museums suit which ages, and when workshops run, alongside parent reviews.',
    checklistTitle: 'What to look for in a museum',
    checklist: [
      'Interactive, hands-on exhibits work best for ages 3–8.',
      'Many museums in Türkiye close on Mondays, so check the opening hours.',
      'Weekend workshops may require booking in advance.',
    ],
    faqs: [
      {
        question: 'From what age are museums suitable?',
        answer:
          'Each museum’s recommended age range is shown on its venue card. Museums with sensory play areas also suit younger children.',
      },
      {
        question: 'Do children pay museum entry?',
        answer:
          'We show prices as Free, Budget, Moderate and Premium. Many museums offer discounts for young children.',
      },
    ],
  },
  aquapark: {
    plural: 'water parks',
    navLabel: 'Water parks',
    intro:
      'Water parks are a summer favourite, but for little ones details such as shallow pools and lifeguard cover make all the difference. Here are the water parks that stand out for families.',
    checklistTitle: 'What to look for in a water park',
    checklist: [
      'Check for a separate, shallow pool area for young children.',
      'The number of lifeguards and their positions matter for safety.',
      'Shaded rest areas and a nursing room make long days easier.',
    ],
    faqs: [
      {
        question: 'When are water parks open?',
        answer:
          'Outdoor water parks are usually seasonal. Check the hours on the venue page and on the venue’s own channels before you go.',
      },
      {
        question: 'Can babies go to a water park?',
        answer:
          'Some water parks have a baby pool. The age range is on the venue card and facilities are on the venue page.',
      },
    ],
  },
  indoor_play: {
    plural: 'indoor play areas',
    navLabel: 'Indoor play areas',
    intro:
      'On rainy or very hot days, indoor play areas are a lifesaver. We show baby sections, hygiene rules and parent seating for every venue.',
    checklistTitle: 'What to look for in an indoor play area',
    checklist: [
      'A separate section for ages 0–3 keeps little ones away from older children.',
      'Feel free to ask how often toys and ball pits are cleaned.',
      'Parent seating should face the play area.',
    ],
    faqs: [
      {
        question: 'Are socks required in indoor play areas?',
        answer: 'Most indoor play areas require socks for hygiene. Bring a spare pair just in case.',
      },
      {
        question: 'Can I book an indoor play area for a birthday party?',
        answer: 'Many venues offer party packages. Contact details are on the venue page.',
      },
    ],
  },
  zoo: {
    plural: 'zoos and farms',
    navLabel: 'Zoos and farms',
    intro:
      'Meeting animals up close is unforgettable for children. We list petting farms and zoos together with parents’ observations on animal welfare and visitor safety.',
    checklistTitle: 'Before you visit',
    checklist: [
      'Animal feeding should happen under staff supervision.',
      'Check for hand-washing points after touching animals.',
      'Shade and rest stops make long walks easier in open areas.',
    ],
    faqs: [
      {
        question: 'Are zoos stroller-friendly?',
        answer: 'Paths vary from venue to venue. Check the accessibility information in the Facilities section.',
      },
      {
        question: 'Do animal feeding sessions cost extra?',
        answer: 'Some venues include feeding in the entry price. We recommend asking the venue for details.',
      },
    ],
  },
  library: {
    plural: 'children’s libraries',
    navLabel: 'Libraries',
    intro:
      'Children’s libraries build a love of reading and offer a calm family outing with free story times and workshops. Find libraries with a children’s section in the city here.',
    checklistTitle: 'Tips for a library visit',
    checklist: [
      'Find out story time and workshop days in advance; most are free.',
      'Look for a cushioned reading corner for younger children.',
      'Many libraries offer free membership in a child’s name.',
    ],
    faqs: [
      {
        question: 'Are children’s libraries open at weekends?',
        answer: 'Opening days vary by library. Current hours are shown on the venue page.',
      },
      {
        question: 'Are library events free?',
        answer: 'Story times and workshops at municipal libraries are mostly free.',
      },
    ],
  },
};
