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
  },
  achen: {
    username: 'achen',
    password: 'Summer2026'
  },
  admin: {
    username: 'admin',
    password: 'admin'
  }
};

// Access-control policy matrix
// User, HTTP method, endpoint, expected status

const MATRIX = [
  ['anon', 'get', '/admin/users', 302],
  ['jdoe', 'get', '/admin/users', 403],
  ['rsmith', 'get', '/admin/users', 403],
  ['achen', 'get', '/admin/users', 403],
  ['admin', 'get', '/admin/users', 200]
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

// Execute the administrative access-control policy
describe('Admin access-control policy', () => {

  test.each(MATRIX)(
    '%s %s %s -> %i',
    async (who, method, path, expected) => {

      const agent = await agentFor(who);
      const res = await agent[method](path);

      // Verify expected HTTP status
      expect(res.status).toBe(expected);

      // Verify administrator access to user data
      if (who === 'admin') {
        expect(res.text).toContain('jdoe');
        expect(res.text).toContain('rsmith');
      }

      // Prevent disclosure of user information
      if (who !== 'admin') {
        expect(res.text).not.toContain('jdoe');
        expect(res.text).not.toContain('rsmith');
      }

      // Verify anonymous users are redirected
      if (who === 'anon') {
        expect(res.headers.location).toBe('/login');
      }
    }
  );

});