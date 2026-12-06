const request = require('supertest');
const app = require('../server');

// Seeded test users
const USERS = {
  jdoe: {
    username: 'jdoe',
    password: 'password1'
  },
  rsmith: {
    username: 'rsmith',
    password: 'letmein'
  }
};

// Access-control policy matrix
// User, HTTP method, endpoint, expected status

const MATRIX = [
  ['anon', 'get', '/claim/1', 302],
  ['rsmith', 'get', '/claim/1', 403],
  ['jdoe', 'get', '/claim/1', 200]
];

// Authenticate users and retain session cookies
async function agentFor(who) {
  const agent = request.agent(app);

  if (who !== 'anon') {
    const login = await agent
      .post('/login')
      .type('form')
      .send(USERS[who]);

    expect(login.status).toBe(302);
    expect(login.headers.location).toBe('/');

    expect(login.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^token=/)
      ])
    );
  }

  return agent;
}

// Execute the access-control policy matrix
describe('Claim access-control policy', () => {

  test.each(MATRIX)(
    '%s %s %s -> %i',
    async (who, method, path, expected) => {

      const agent = await agentFor(who);
      const res = await agent[method](path);

      // Verify expected HTTP status
      expect(res.status).toBe(expected);

      // Verify authorised access to claim data
      if (who === 'jdoe') {
        expect(res.text).toContain('Dublin Coach');
      }

      // Verify protected data is not disclosed
      if (who !== 'jdoe') {
        expect(res.text).not.toContain('Dublin Coach');
      }

      // Verify anonymous users are redirected
      if (who === 'anon') {
        expect(res.headers.location).toBe('/login');
      }
    }
  );

});