// Question bank shared by the online game and the offline solo game.
// The server copy lives in server/questions.js; keep the two in sync.

class SoloQuestion {
  final String text;
  final List<String> choices;
  final int answer;
  final String category;
  const SoloQuestion(this.text, this.choices, this.answer, [this.category = 'general']);
}

const soloQuestions = <SoloQuestion>[
  SoloQuestion('What is the capital of Egypt?', ['Alexandria', 'Cairo', 'Giza', 'Aswan'], 1, 'general'),
  SoloQuestion('How many days are in a week?', ['5', '6', '7', '8'], 2, 'general'),
  SoloQuestion('What is the largest planet in the solar system?', ['Earth', 'Mars', 'Jupiter', 'Saturn'], 2, 'general'),
  SoloQuestion('What is the longest river in Africa?', ['Nile', 'Congo', 'Niger', 'Zambezi'], 0, 'general'),
  SoloQuestion('What is 12 x 8?', ['88', '96', '108', '104'], 1, 'general'),
  SoloQuestion('Which animal is known as the king of the jungle?', ['Tiger', 'Elephant', 'Lion', 'Wolf'], 2, 'general'),
  SoloQuestion('Which gas do we breathe to stay alive?', ['Oxygen', 'Nitrogen', 'Helium', 'Hydrogen'], 0, 'general'),
  SoloQuestion('On which continent is Egypt?', ['Asia', 'Europe', 'Africa', 'South America'], 2, 'general'),
  SoloQuestion('How many colors are in a rainbow?', ['5', '6', '7', '9'], 2, 'general'),
  SoloQuestion('Which is the largest country in the world by area?', ['China', 'Canada', 'Russia', 'United States'], 2, 'general'),
  SoloQuestion('Which programming language is used with Flutter?', ['Java', 'Dart', 'Swift', 'Ruby'], 1, 'general'),
  SoloQuestion('Who invented the practical electric light bulb?', ['Newton', 'Edison', 'Tesla', 'Einstein'], 1, 'general'),
  SoloQuestion('What is the fastest land animal?', ['Cheetah', 'Horse', 'Lion', 'Gazelle'], 0, 'general'),
  SoloQuestion('How many players does a football (soccer) team have on the pitch?', ['9', '10', '11', '12'], 2, 'general'),
  SoloQuestion('What is the largest ocean in the world?', ['Atlantic', 'Indian', 'Arctic', 'Pacific'], 3, 'general'),
  SoloQuestion('What is the currency of Japan?', ['Yuan', 'Yen', 'Won', 'Rupee'], 1, 'general'),
  SoloQuestion('Which organ pumps blood around the body?', ['Liver', 'Lung', 'Heart', 'Kidney'], 2, 'general'),
  SoloQuestion('What is the square root of 144?', ['10', '11', '12', '14'], 2, 'general'),
  SoloQuestion('In which city is the Eiffel Tower?', ['London', 'Rome', 'Madrid', 'Paris'], 3, 'general'),
  SoloQuestion('Which planet is known as the Red Planet?', ['Mars', 'Venus', 'Mercury', 'Uranus'], 0, 'general'),
  SoloQuestion('How many sides does a triangle have?', ['2', '3', '4', '5'], 1, 'general'),
  SoloQuestion('Which is the smallest country in the world by area?', ['Monaco', 'Malta', 'Vatican City', 'Liechtenstein'], 2, 'general'),
  SoloQuestion('Which tool is used to store and share code between programmers?', ['GitHub', 'Spotify', 'Netflix', 'Canva'], 0, 'general'),
  SoloQuestion('What color is an emerald?', ['Red', 'Green', 'Blue', 'Yellow'], 1, 'general'),
  SoloQuestion('How many minutes are in one hour?', ['50', '60', '90', '100'], 1, 'general'),
  SoloQuestion('What is 15 + 27?', ['41', '42', '43', '52'], 1, 'general'),
  SoloQuestion('Which animal is called the ship of the desert?', ['Camel', 'Horse', 'Donkey', 'Sheep'], 0, 'general'),
  SoloQuestion('Which planet is famous for its rings?', ['Jupiter', 'Saturn', 'Neptune', 'Earth'], 1, 'general'),
  SoloQuestion('Which part of a plant absorbs water from the soil?', ['Leaf', 'Flower', 'Root', 'Fruit'], 2, 'general'),
  SoloQuestion('How many letters are in the English alphabet?', ['24', '26', '28', '30'], 1, 'general'),
  SoloQuestion('Which country does this flag belong to? 🇯🇵', ['South Korea', 'China', 'Japan', 'Thailand'], 2, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇪🇬', ['Egypt', 'Yemen', 'Iraq', 'Syria'], 0, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇫🇷', ['Netherlands', 'France', 'Russia', 'Italy'], 1, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇧🇷', ['Argentina', 'Portugal', 'Brazil', 'Colombia'], 2, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇨🇦', ['Canada', 'Peru', 'Austria', 'Switzerland'], 0, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇩🇪', ['Belgium', 'Germany', 'Romania', 'Ukraine'], 1, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇸🇦', ['UAE', 'Jordan', 'Saudi Arabia', 'Kuwait'], 2, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇹🇷', ['Tunisia', 'Turkey', 'Pakistan', 'Morocco'], 1, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇮🇹', ['Italy', 'Mexico', 'Ireland', 'Hungary'], 0, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇬🇧', ['Australia', 'United Kingdom', 'New Zealand', 'Iceland'], 1, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇮🇳', ['India', 'Nigeria', 'Iran', 'Bangladesh'], 0, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇪🇸', ['Portugal', 'Mexico', 'Cuba', 'Spain'], 3, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇨🇭', ['Denmark', 'Switzerland', 'Norway', 'Tunisia'], 1, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇲🇦', ['Morocco', 'Algeria', 'Libya', 'Jordan'], 0, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇰🇷', ['Japan', 'Philippines', 'South Korea', 'Vietnam'], 2, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇿🇦', ['South Africa', 'Kenya', 'Ghana', 'Zimbabwe'], 0, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇦🇷', ['Uruguay', 'Argentina', 'Honduras', 'El Salvador'], 1, 'flags'),
  SoloQuestion('Which country does this flag belong to? 🇵🇸', ['Jordan', 'Sudan', 'Palestine', 'Kuwait'], 2, 'flags'),
  SoloQuestion('How many colors are in the Egyptian flag?', ['2', '3', '4', '5'], 1, 'flags'),
  SoloQuestion('Which color is in the middle of the Egyptian flag?', ['Red', 'White', 'Black', 'Green'], 1, 'flags'),
  SoloQuestion('Which symbol is in the middle of the Egyptian flag?', ['Star', 'Crescent', 'Eagle', 'Sun'], 2, 'flags'),
  SoloQuestion('Which shape is on the flag of Canada?', ['Maple leaf', 'Star', 'Crescent', 'Tree'], 0, 'flags'),
  SoloQuestion('Which flag has a red circle on a white background?', ['Japan', 'Switzerland', 'Poland', 'Canada'], 0, 'flags'),
];
