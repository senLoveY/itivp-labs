'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      const options = { transaction };
      await query.addColumn('DirectMessages', 'editedAt', { type: Sequelize.DATE }, options);
      await query.addColumn('DirectMessages', 'deletedAt', { type: Sequelize.DATE }, options);
      await query.createTable('DirectMessageHides', {
        userId: {
          type: Sequelize.INTEGER, primaryKey: true,
          references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE'
        },
        messageId: {
          type: Sequelize.INTEGER, primaryKey: true,
          references: { model: 'DirectMessages', key: 'id' }, onDelete: 'CASCADE'
        }
      }, options);
      await query.addIndex('DirectMessageHides', ['messageId'], options);
    });
  },

  async down(query) {
    await query.sequelize.transaction(async transaction => {
      const options = { transaction };
      await query.dropTable('DirectMessageHides', options);
      await query.removeColumn('DirectMessages', 'deletedAt', options);
      await query.removeColumn('DirectMessages', 'editedAt', options);
    });
  }
};
