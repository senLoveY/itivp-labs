'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      const options = { transaction };
      const account = {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Users', key: 'id' },
        onDelete: 'CASCADE'
      };

      await query.addColumn('Users', 'allowMessagesFromAll', {
        type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false
      }, options);
      await query.createTable('DirectChats', {
        id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
        lowUserId: account,
        highUserId: account,
        lowReadId: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        highReadId: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        lastMessageId: Sequelize.INTEGER
      }, options);
      await query.addIndex('DirectChats', ['lowUserId', 'highUserId'], { ...options, unique: true });
      await query.addIndex('DirectChats', ['lowUserId', 'lastMessageId'], options);
      await query.addIndex('DirectChats', ['highUserId', 'lastMessageId'], options);
      await query.sequelize.query(
        'ALTER TABLE "DirectChats" ADD CONSTRAINT direct_chat_order CHECK ("lowUserId" < "highUserId")',
        options
      );

      await query.createTable('DirectMessages', {
        id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
        chatId: {
          type: Sequelize.INTEGER, allowNull: false,
          references: { model: 'DirectChats', key: 'id' }, onDelete: 'CASCADE'
        },
        senderId: account,
        clientId: { type: Sequelize.UUID, allowNull: false },
        text: { type: Sequelize.TEXT, allowNull: false },
        createdAt: { type: Sequelize.DATE, allowNull: false }
      }, options);
      await query.addIndex('DirectMessages', ['chatId', 'id'], options);
      await query.addIndex('DirectMessages', ['chatId', 'senderId', 'clientId'], { ...options, unique: true });
      await query.createTable('MessageBlocks', {
        blockerId: { ...account, primaryKey: true },
        blockedId: { ...account, primaryKey: true }
      }, options);
    });
  },

  async down(query) {
    await query.sequelize.transaction(async transaction => {
      const options = { transaction };
      await query.dropTable('MessageBlocks', options);
      await query.dropTable('DirectMessages', options);
      await query.dropTable('DirectChats', options);
      await query.removeColumn('Users', 'allowMessagesFromAll', options);
    });
  }
};
