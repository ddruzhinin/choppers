import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi';
import { validGame, otherPeer } from './pairing.mjs';
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TableName = process.env.TABLE_NAME;
export function makeHandler(store, post, now = () => Math.floor(Date.now() / 1000)) {
  return async event => {
    const connection = event.requestContext.connectionId;
    const send = (id, data) => post(id, data, event);
    const error = message => send(connection, { error: message });
    if (event.requestContext.routeKey === '$connect') return { statusCode: 200 };
    const membership = await store.get('connection:' + connection);
    if (event.requestContext.routeKey === '$disconnect') {
      if (membership) {
        const room = await store.get(membership.game);
        const peer = otherPeer(room, connection, now());
        await store.remove(membership.game); // A departed seat cannot be silently reused.
        await store.remove('connection:' + connection);
        if (peer) await send(peer, { type: 'departed' }).catch(() => {});
      }
      return { statusCode: 200 };
    }
    let data;
    try { data = JSON.parse(event.body); } catch { await error('Invalid request'); return { statusCode: 200 }; }
    try {
      if (data.action === 'create' || data.action === 'join') {
        if (membership || !validGame(data.game)) { await error('Invalid game'); return { statusCode: 200 }; }
        const expires = now() + 3600;
        if (data.action === 'create') {
          await store.create({ id: data.game, host: connection, expires });
        } else {
          const room = await store.get(data.game);
          if (!room || room.expires <= now()) { await error('Invite expired'); return { statusCode: 200 }; }
          if (room.host === connection) { await error('Invalid game'); return { statusCode: 200 }; }
          await store.claim(data.game, connection, now());
        }
        await store.create({ id: 'connection:' + connection, game: data.game, expires });
        if (data.action === 'create') await send(connection, { type: 'created' });
        else {
          const room = await store.get(data.game);
          await send(connection, { type: 'joined' });
          await send(room.host, { type: 'joined' });
        }
      } else if (data.action === 'signal') {
        const room = membership && await store.get(membership.game);
        const peer = otherPeer(room, connection, now());
        if (!peer) await error('Invite expired or peer unavailable');
        else if (data.description && ['offer', 'answer'].includes(data.description.type) && typeof data.description.sdp === 'string' && data.description.sdp.length < 20000)
          await send(peer, { description: data.description });
        else if (data.candidate && typeof data.candidate.candidate === 'string' && data.candidate.candidate.length < 4000)
          await send(peer, { candidate: data.candidate });
        else await error('Invalid signal');
      } else await error('Invalid action');
    } catch (err) {
      await error(err.name === 'ConditionalCheckFailedException' ? 'Invite full or expired' : 'Signalling failed');
    }
    return { statusCode: 200 };
  };
}
const store = {
  async get(id) { return (await db.send(new GetCommand({ TableName, Key: { id }, ConsistentRead: true }))).Item; },
  create(Item) { return db.send(new PutCommand({ TableName, Item, ConditionExpression: 'attribute_not_exists(id)' })); },
  claim(id, guest, now) { return db.send(new UpdateCommand({ TableName, Key: { id }, UpdateExpression: 'SET guest = :guest', ConditionExpression: 'attribute_exists(id) AND expires > :now AND attribute_not_exists(guest)', ExpressionAttributeValues: { ':guest': guest, ':now': now } })); },
  remove(id) { return db.send(new DeleteCommand({ TableName, Key: { id } })); }
};
export const handler = makeHandler(store, async (ConnectionId, data, event) => {
  const api = new ApiGatewayManagementApiClient({ endpoint: `https://${event.requestContext.domainName}/${event.requestContext.stage}` });
  await api.send(new PostToConnectionCommand({ ConnectionId, Data: Buffer.from(JSON.stringify(data)) }));
});
