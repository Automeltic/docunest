/**
 * User Management API
 * @description RESTful API for managing users and their profiles
 * @title User API
 * @version 1.0.0
 */

/**
 * @get /users
 * @summary List all users
 * @description Returns a paginated list of all registered users in the system
 * @tag Users
 * @operationId listUsers
 * @response 200 OK List of users
 * @response 401 Unauthorized
 * @response 500 Internal Server Error
 */
async function getUsers(req, res) {
  const { page = 1, limit = 20 } = req.query;
  const users = await User.findAll({ page, limit });
  res.json(users);
}

/**
 * @get /users/{id}
 * @summary Get user by ID
 * @description Returns a single user by their unique identifier
 * @tag Users
 * @operationId getUser
 * @param {integer} id.path.required - User ID
 * @response 200 OK User details
 * @response 404 Not Found
 */
async function getUserById(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json(user);
}

/**
 * @post /users
 * @summary Create new user
 * @description Creates a new user account
 * @tag Users
 * @operationId createUser
 * @body {
 *   "email": "user@example.com",
 *   "name": "John Doe",
 *   "password": "securepassword123"
 * }
 * @response 201 Created User created successfully
 * @response 400 Bad Request
 */
async function createUser(req, res) {
  const { email, name, password } = req.body;

  const existingUser = await User.findByEmail(email);
  if (existingUser) {
    return res.status(400).json({ error: 'Email already registered' });
  }

  const user = await User.create({ email, name, password });
  res.status(201).json(user);
}

/**
 * @put /users/{id}
 * @summary Update user
 * @description Updates an existing user's information
 * @tag Users
 * @operationId updateUser
 * @param {integer} id.path.required - User ID
 * @body {
 *   "name": "Jane Doe",
 *   "bio": "Software engineer"
 * }
 * @response 200 OK User updated
 * @response 404 Not Found
 */
async function updateUser(req, res) {
  const user = await User.update(req.params.id, req.body);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json(user);
}

/**
 * @delete /users/{id}
 * @summary Delete user
 * @description Permanently deletes a user account
 * @tag Users
 * @operationId deleteUser
 * @param {integer} id.path.required - User ID
 * @response 204 No Content
 * @response 404 Not Found
 */
async function deleteUser(req, res) {
  const deleted = await User.delete(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.status(204).send();
}

/**
 * @get /users/{id}/posts
 * @summary Get user's posts
 * @description Returns all posts created by a specific user
 * @tag Users
 * @tag Posts
 * @operationId getUserPosts
 * @param {integer} id.path.required - User ID
 * @param {integer} page.query - Page number
 * @param {integer} limit.query - Items per page
 * @response 200 OK List of posts
 * @response 404 Not Found
 */
async function getUserPosts(req, res) {
  const posts = await Post.findByUserId(req.params.id, req.query);
  res.json(posts);
}
