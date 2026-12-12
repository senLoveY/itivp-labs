'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.addColumn('DirectMessages', 'replyToId', {
      type: Sequelize.INTEGER,
      references: { model: 'DirectMessages', key: 'id' },
      onDelete: 'SET NULL'
    });
  },

  async down(query) {
    await query.removeColumn('DirectMessages', 'replyToId');
  }
};
