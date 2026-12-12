'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.addColumn('Users', 'pinnedTweetId', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'Tweets', key: 'id' },
      onDelete: 'SET NULL'
    });
  },

  async down(query) {
    await query.removeColumn('Users', 'pinnedTweetId');
  }
};
