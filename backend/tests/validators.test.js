const { registerSchema, loginSchema } = require('../src/validators/auth.validator');
const { createQuestionSchema } = require('../src/validators/question.validator');

describe('auth validators', () => {
  it('accepts a valid registration payload', () => {
    const result = registerSchema.parse({
      firstName: 'Chiamaka',
      lastName: 'Okafor',
      email: 'chiamaka@example.com',
      password: 'StrongPass1!',
      role: 'STUDENT',
    });
    expect(result.email).toBe('chiamaka@example.com');
  });

  it('rejects a password without a number or symbol', () => {
    expect(() =>
      registerSchema.parse({
        firstName: 'Chiamaka',
        lastName: 'Okafor',
        email: 'chiamaka@example.com',
        password: 'weakpassword',
      })
    ).toThrow();
  });

  it('rejects an invalid email on login', () => {
    expect(() => loginSchema.parse({ email: 'not-an-email', password: 'x' })).toThrow();
  });
});

describe('question validator', () => {
  it('accepts a well-formed MCQ question', () => {
    const result = createQuestionSchema.parse({
      subjectId: '11111111-1111-1111-1111-111111111111',
      type: 'MCQ',
      difficulty: 'MEDIUM',
      prompt: 'What is 2 + 2?',
      options: [
        { key: 'A', text: '3' },
        { key: 'B', text: '4' },
      ],
      correctAnswer: 'B',
    });
    expect(result.correctAnswer).toBe('B');
  });

  it('rejects a question missing a prompt', () => {
    expect(() =>
      createQuestionSchema.parse({
        subjectId: '11111111-1111-1111-1111-111111111111',
        correctAnswer: 'B',
      })
    ).toThrow();
  });
});
