import { Server as SocketIOServer, Socket } from 'socket.io';
import { prisma } from '../index.js';

interface RoomDocument {
  slug: string;
  version: string;
  users: Map<string, { socketId: string; displayName: string; cursorPos?: any }>;
  content: any;
  operations: any[];
}

const documents = new Map<string, RoomDocument>();

interface ServerToClientEvents {
  'doc:update': (data: { ops: any[]; version: number }) => void;
  'doc:ack': (data: { version: number }) => void;
  'doc:presence': (users: Array<{ userId: string; displayName: string; cursorPos?: any }>) => void;
  'comment:new': (comment: any) => void;
  'version:published': (data: { version: string; projectSlug: string }) => void;
  'error': (data: { message: string }) => void;
}

interface ClientToServerEvents {
  'doc:join': (data: { projectSlug: string; version: string; token: string }) => void;
  'doc:leave': (data: { projectSlug: string; version: string }) => void;
  'doc:update': (data: { ops: any[] }) => void;
  'doc:presence': (data: { displayName: string; cursorPos?: any }) => void;
}

export function setupWebSocket(io: SocketIOServer): void {
  io.on('connection', (socket: Socket) => {
    console.log('WebSocket client connected:', socket.id);

    let currentUser: { id: string; email: string; displayName: string } | null = null;
    let currentRoom: string | null = null;

    socket.on('doc:join', async (data: { projectSlug: string; version: string; token: string }) => {
      try {
        const { projectSlug, version, token } = data;

        const user = await authenticateSocketToken(token);
        if (!user) {
          socket.emit('error', { message: 'Authentication failed' });
          return;
        }

        currentUser = user;
        currentRoom = `${projectSlug}:${version}`;

        socket.join(currentRoom);

        if (!documents.has(currentRoom)) {
          const project = await prisma.project.findUnique({
            where: { slug: projectSlug }
          });

          if (!project) {
            socket.emit('error', { message: 'Project not found' });
            return;
          }

          const specVersion = await prisma.version.findFirst({
            where: {
              projectId: project.id,
              version
            }
          });

          if (!specVersion) {
            socket.emit('error', { message: 'Version not found' });
            return;
          }

          documents.set(currentRoom, {
            slug: projectSlug,
            version,
            users: new Map(),
            content: specVersion.spec,
            operations: []
          });
        }

        const doc = documents.get(currentRoom)!;
        doc.users.set(user.id, {
          socketId: socket.id,
          displayName: user.displayName
        });

        const usersInRoom = Array.from(doc.users.entries()).map(([userId, userData]) => ({
          userId,
          displayName: userData.displayName,
          cursorPos: userData.cursorPos
        }));

        io.to(currentRoom).emit('doc:presence', usersInRoom);

        socket.emit('doc:ack', { version: doc.operations.length });

        console.log(`User ${user.email} joined room ${currentRoom}`);
      } catch (error) {
        console.error('Error joining document room:', error);
        socket.emit('error', { message: 'Failed to join document' });
      }
    });

    socket.on('doc:leave', (data: { projectSlug: string; version: string }) => {
      if (currentUser && currentRoom) {
        const doc = documents.get(currentRoom);
        if (doc) {
          doc.users.delete(currentUser.id);
          const usersInRoom = Array.from(doc.users.entries()).map(([userId, userData]) => ({
            userId,
            displayName: userData.displayName,
            cursorPos: userData.cursorPos
          }));
          io.to(currentRoom).emit('doc:presence', usersInRoom);
        }

        socket.leave(currentRoom);
        console.log(`User ${currentUser.email} left room ${currentRoom}`);
        currentRoom = null;
      }
    });

    socket.on('doc:update', (data: { ops: any[] }) => {
      if (!currentUser || !currentRoom) {
        socket.emit('error', { message: 'Not in a document room' });
        return;
      }

      const doc = documents.get(currentRoom);
      if (!doc) {
        socket.emit('error', { message: 'Document not found' });
        return;
      }

      doc.operations.push(...data.ops);

      socket.to(currentRoom).emit('doc:update', {
        ops: data.ops,
        version: doc.operations.length
      });
    });

    socket.on('doc:presence', (data: { displayName: string; cursorPos?: any }) => {
      if (!currentUser || !currentRoom) return;

      const doc = documents.get(currentRoom);
      if (!doc) return;

      const userData = doc.users.get(currentUser.id);
      if (userData) {
        userData.displayName = data.displayName;
        userData.cursorPos = data.cursorPos;
      }

      socket.to(currentRoom).emit('doc:presence', Array.from(doc.users.entries()).map(([userId, ud]) => ({
        userId,
        displayName: ud.displayName,
        cursorPos: ud.cursorPos
      })));
    });

    socket.on('disconnect', () => {
      if (currentUser && currentRoom) {
        const doc = documents.get(currentRoom);
        if (doc) {
          doc.users.delete(currentUser.id);
          const usersInRoom = Array.from(doc.users.entries()).map(([userId, userData]) => ({
            userId,
            displayName: userData.displayName,
            cursorPos: userData.cursorPos
          }));
          io.to(currentRoom).emit('doc:presence', usersInRoom);
        }
        console.log(`User ${currentUser.email} disconnected from ${currentRoom}`);
      }
    });
  });
}

async function authenticateSocketToken(token: string): Promise<{ id: string; email: string; displayName: string } | null> {
  try {
    const session = await prisma.session.findUnique({
      where: { token },
      include: { user: true }
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    return {
      id: session.user.id,
      email: session.user.email,
      displayName: session.user.displayName || session.user.email.split('@')[0]
    };
  } catch {
    return null;
  }
}

export function emitVersionPublished(
  io: SocketIOServer,
  projectSlug: string,
  version: string
): void {
  io.to(`${projectSlug}:${version}`).emit('version:published', {
    version,
    projectSlug
  });
}

export function emitNewComment(
  io: SocketIOServer,
  projectSlug: string,
  version: string,
  comment: any
): void {
  io.to(`${projectSlug}:${version}`).emit('comment:new', comment);
}
